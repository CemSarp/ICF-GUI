//! VPN hand-off (ADR-042). Off campus the Informatics SSH gateways only answer through a VPN.
//! Before ssh starts (so no password is sent anywhere), `connect` checks that the first gateway
//! hop accepts a TCP connection. If it doesn't, the UI offers to connect the School VPN through
//! the user's own Tunnelblick: one fixed AppleScript, with the configuration name passed as an
//! argument (never spliced into the script). Tunnelblick asks for and keeps the VPN password;
//! this app never sees it.

use crate::commands::AppState;
use crate::errors::{sanitize_text, AppError, AppResult, ErrorCode};
use crate::ssh::Resolved;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::State;

const TUNNELBLICK: &str = "/Applications/Tunnelblick.app";
const PROBE_TIMEOUT: Duration = Duration::from_secs(5);
/// Tunnelblick may show its own password dialog, so give the user time to type.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(150);

/// Asks Tunnelblick to connect `item 1 of argv` and waits for CONNECTED, or for it to give up
/// (EXITING after a few seconds, e.g. the user cancelled Tunnelblick's password dialog).
const CONNECT_SCRIPT: &str = r#"on run argv
	set n to item 1 of argv
	tell application "Tunnelblick"
		connect n
		repeat with i from 1 to 120
			set s to state of first configuration where name = n
			if s is "CONNECTED" then return s
			if i > 5 and s is "EXITING" then return s
			delay 1
		end repeat
		return s
	end tell
end run"#;

/// The hop to check: the first jump host, when it is an Informatics gateway reached directly
/// (no ProxyCommand). Other setups are left alone.
pub fn gateway(resolved: &Resolved) -> Option<(&str, u16)> {
    if resolved.uses_proxy_command || resolved.hops.len() < 2 {
        return None;
    }
    let h = &resolved.hops[0];
    h.hostname.to_ascii_lowercase().ends_with(".inf.ed.ac.uk").then_some((h.hostname.as_str(), h.port))
}

/// One TCP connect, closed at once; no SSH traffic. Runs once per sign-in, never polled.
pub async fn reachable(host: &str, port: u16) -> bool {
    matches!(tokio::time::timeout(PROBE_TIMEOUT, tokio::net::TcpStream::connect((host, port))).await, Ok(Ok(_)))
}

pub fn unreachable_error(host: &str) -> AppError {
    AppError::new(
        ErrorCode::VpnRequired,
        format!(
            "Can't reach {host}. Off campus, the Informatics gateways only answer through a VPN. Connect the VPN, then sign in again. No password was sent."
        ),
    )
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VpnStatus {
    pub tunnelblick_installed: bool,
    /// Tunnelblick configuration names (private first, then shared), as Tunnelblick shows them.
    pub configurations: Vec<String>,
}

fn config_dirs(home: &Path) -> [PathBuf; 2] {
    [home.join("Library/Application Support/Tunnelblick/Configurations"), PathBuf::from("/Library/Application Support/Tunnelblick/Shared")]
}

/// Names of installed `.tblk` configurations, read from disk (does not start Tunnelblick).
/// ponytail: top-level only; Tunnelblick folders ("Folder/Name") are skipped.
fn configurations(dirs: &[PathBuf]) -> Vec<String> {
    let mut out = Vec::new();
    for d in dirs {
        let Ok(rd) = std::fs::read_dir(d) else { continue };
        let mut names: Vec<String> = rd
            .flatten()
            .filter_map(|e| e.file_name().to_str()?.strip_suffix(".tblk").map(str::to_string))
            .filter(|n| !n.is_empty() && !out.contains(n))
            .collect();
        names.sort();
        out.extend(names);
    }
    out
}

#[tauri::command]
pub fn vpn_status(state: State<AppState>) -> VpnStatus {
    VpnStatus { tunnelblick_installed: Path::new(TUNNELBLICK).exists(), configurations: configurations(&config_dirs(&state.env.home)) }
}

static CONNECTING: AtomicBool = AtomicBool::new(false);

/// Connect one installed Tunnelblick configuration and wait until it reports CONNECTED.
#[tauri::command]
pub async fn vpn_connect(state: State<'_, AppState>, configuration: String) -> AppResult<()> {
    if !Path::new(TUNNELBLICK).exists() {
        return Err(AppError::invalid("Tunnelblick is not installed in /Applications."));
    }
    if !configurations(&config_dirs(&state.env.home)).contains(&configuration) {
        return Err(AppError::invalid("That VPN configuration is not installed in Tunnelblick."));
    }
    if CONNECTING.swap(true, Ordering::SeqCst) {
        return Err(AppError::invalid("Already connecting the VPN."));
    }
    let r = run_connect(&configuration).await;
    CONNECTING.store(false, Ordering::SeqCst);
    r
}

async fn run_connect(configuration: &str) -> AppResult<()> {
    let mut cmd = tokio::process::Command::new("/usr/bin/osascript");
    cmd.args(["-e", CONNECT_SCRIPT, "--", configuration]);
    let out = crate::ssh::run_capture(cmd, None, CONNECT_TIMEOUT, 4096)
        .await
        .map_err(|_| AppError::new(ErrorCode::VpnRequired, "The VPN did not connect in time. Check Tunnelblick, then sign in again."))?;
    if out.code != Some(0) {
        return Err(connect_failure(&out.stderr));
    }
    match out.stdout.trim() {
        "CONNECTED" => Ok(()),
        s => {
            Err(AppError::new(ErrorCode::VpnRequired, format!("Tunnelblick did not connect (state: {}). Check Tunnelblick for details.", sanitize_text(s, 40))))
        }
    }
}

fn connect_failure(stderr: &str) -> AppError {
    if stderr.contains("-1743") {
        AppError::new(
            ErrorCode::VpnRequired,
            "macOS did not allow ICF Control Center to control Tunnelblick. Turn it on in System Settings → Privacy & Security → Automation, then try again.",
        )
    } else {
        AppError::new(ErrorCode::VpnRequired, format!("Could not ask Tunnelblick to connect: {}", sanitize_text(stderr, 160)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ssh::Hop;

    fn hops(names: &[&str], proxy: bool) -> Resolved {
        Resolved {
            hops: names.iter().map(|h| Hop { alias: h.to_string(), user: "s1".into(), hostname: h.to_string(), port: 22 }).collect(),
            uses_proxy_command: proxy,
        }
    }

    #[test]
    fn checks_only_a_direct_informatics_gateway() {
        assert_eq!(gateway(&hops(&["student.ssh.inf.ed.ac.uk", "icf"], false)), Some(("student.ssh.inf.ed.ac.uk", 22)));
        assert_eq!(gateway(&hops(&["Student.SSH.inf.ed.ac.uk", "icf"], false)).map(|g| g.1), Some(22));
        assert_eq!(gateway(&hops(&["icf"], false)), None, "no jump host (on campus or own setup)");
        assert_eq!(gateway(&hops(&["student.ssh.inf.ed.ac.uk", "icf"], true)), None, "ProxyCommand wins");
        assert_eq!(gateway(&hops(&["jump.example.org", "icf"], false)), None, "not an Informatics gateway");
    }

    #[test]
    fn lists_tblk_configurations_without_duplicates() {
        let root = std::env::temp_dir().join(format!("icfcc-vpn-{}", crate::util::random_hex(6)));
        let (a, b) = (root.join("private"), root.join("shared"));
        for p in [a.join("IF1.tblk"), a.join("AT1.tblk"), a.join("notes"), b.join("IF1.tblk"), b.join("Other.tblk")] {
            std::fs::create_dir_all(p).unwrap();
        }
        assert_eq!(configurations(&[a, b, root.join("missing")]), ["AT1", "IF1", "Other"]);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn script_takes_the_name_as_an_argument() {
        assert!(CONNECT_SCRIPT.contains("item 1 of argv") && !CONNECT_SCRIPT.contains('{'));
        assert_eq!(connect_failure("execution error: Not authorized to send Apple events to Tunnelblick. (-1743)").code, ErrorCode::VpnRequired);
    }
}
