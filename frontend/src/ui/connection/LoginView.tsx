import { useState } from 'react';
import { Dialog, Notice } from '../components/ui';
import { HEAD_NODES, useLogin } from '../../logic/connection/useLogin';
import { formatTime } from '../../logic/format';
import type { ConnectionStatus } from '../../types';

const SSH_EXAMPLE = `Host edinburgh-jump
    HostName student.ssh.inf.ed.ac.uk
    User <UUN>

Host icf
    HostName icf
    User <UUN>
    ProxyJump edinburgh-jump
    ServerAliveInterval 60
    ServerAliveCountMax 3`;

export function LoginView({ status, onHandbook }: { status: ConnectionStatus; onHandbook?: () => void }) {
  const {
    profiles,
    profile,
    selectProfile,
    username,
    setUsername,
    authMode,
    setAuthMode,
    password,
    setPassword,
    gatewayPassword,
    setGatewayPassword,
    remember,
    setRemember,
    sameForBoth,
    setSameForBoth,
    alias,
    setAlias,
    jumpHost,
    setJumpHost,
    error,
    connecting,
    saved,
    locked,
    connect,
    forget,
    cancel,
    openDemo,
    vpn,
    vpnConfig,
    setVpnConfig,
    vpnBusy,
    connectVpn,
    openVpnGuide,
  } = useLogin(status);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmForget, setConfirmForget] = useState(false);

  return (
    <main className="login" id="main">
      <form
        className="card login-card"
        onSubmit={(e) => {
          e.preventDefault();
          void connect();
        }}
        aria-labelledby="login-title"
      >
        <h1 id="login-title">Connect to ICF</h1>
        <p className="muted">
          Signs in with macOS OpenSSH through your SSH config (alias <code>{alias}</code>). Nothing is submitted or
          changed on ICF until you confirm it.
        </p>

        {profiles.length > 1 && (
          <label className="field">
            <span>Profile</span>
            <select value={profile?.id} onChange={(e) => selectProfile(e.target.value)} disabled={connecting}>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="field">
          <span id="head-node-label">Head node</span>
          <div
            className="segmented choice"
            role="radiogroup"
            aria-labelledby="head-node-label"
            aria-describedby="head-node-help"
          >
            {HEAD_NODES.map((h) => (
              <label key={h}>
                <input
                  type="radio"
                  name="head-node"
                  checked={alias === h}
                  onChange={() => setAlias(h)}
                  disabled={connecting}
                />
                {h}
              </label>
            ))}
          </div>
          <small id="head-node-help" className="muted">
            {(HEAD_NODES as readonly string[]).includes(alias)
              ? 'If one head node is down, sign in through the other.'
              : `Using the custom SSH alias "${alias}" from Advanced connection settings.`}
          </small>
        </div>

        <fieldset className="segmented" disabled={connecting}>
          <legend>Sign-in method</legend>
          <label>
            <input type="radio" name="mode" checked={authMode === 'agent'} onChange={() => setAuthMode('agent')} />
            Use existing SSH config / agent <span className="muted">(recommended)</span>
          </label>
          <label>
            <input
              type="radio"
              name="mode"
              checked={authMode === 'password'}
              onChange={() => setAuthMode('password')}
            />
            Username and password
          </label>
        </fieldset>

        <label className="field">
          <span>Username (UUN)</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            placeholder="from SSH config if empty"
            autoComplete="username"
            autoCapitalize="off"
            spellCheck={false}
            disabled={connecting}
          />
        </label>

        {authMode === 'password' && (
          <>
            <div className="field">
              <label htmlFor="password">Password</label>
              <div className="input-row">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  aria-describedby="password-help"
                  placeholder={saved.length ? 'Leave empty to use the saved password' : ''}
                  disabled={connecting}
                />
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <small id="password-help" className="muted">
                Used for the ICF login host. The gateway asks separately unless you choose otherwise below.
              </small>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                disabled={connecting}
              />
              Remember password in macOS Keychain
            </label>
            {saved.length > 0 && (
              <div className="saved">
                <span>Saved in Keychain: {saved.join(', ')}</span>
                <button
                  type="button"
                  className="btn ghost danger"
                  onClick={() => setConfirmForget(true)}
                  disabled={connecting}
                >
                  Forget saved password
                </button>
              </div>
            )}
          </>
        )}

        <details className="advanced">
          <summary>Advanced connection settings</summary>
          <label className="field">
            <span>SSH host alias (overrides the head node)</span>
            <input
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
              autoCapitalize="off"
              spellCheck={false}
              disabled={connecting}
            />
          </label>
          <label className="field">
            <span>Jump host override</span>
            <input
              value={jumpHost}
              onChange={(e) => setJumpHost(e.target.value)}
              placeholder="empty = from SSH config, else student.ssh.inf.ed.ac.uk"
              autoCapitalize="off"
              spellCheck={false}
              disabled={connecting}
            />
          </label>
          {authMode === 'password' && (
            <>
              <label className="field">
                <span>Gateway password (if different)</span>
                <input
                  type="password"
                  value={gatewayPassword}
                  onChange={(e) => setGatewayPassword(e.target.value)}
                  autoComplete="off"
                  disabled={connecting || sameForBoth}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={sameForBoth}
                  onChange={(e) => setSameForBoth(e.target.checked)}
                  disabled={connecting}
                />
                Use the same password for the gateway and ICF
              </label>
            </>
          )}
          <details>
            <summary>Example ~/.ssh/config (not modified by this app)</summary>
            <pre className="code">{SSH_EXAMPLE}</pre>
          </details>
        </details>

        {locked && (
          <Notice tone="bad" title="Sign-in paused">
            {status.failedAttempts} failed attempts. Wait until {formatTime(status.lockedUntil)} and check your password
            to avoid an account lockout.
          </Notice>
        )}
        {error && !locked && <Notice tone="bad">{error}</Notice>}
        {vpn && !connecting && (
          <Notice tone="info" title="Connect the VPN">
            {vpn.tunnelblickInstalled && vpn.configurations.length > 0 ? (
              <>
                <p>
                  Tunnelblick may ask for your VPN password: your UUN followed by <code>/ovpn</code> and the password
                  you set for it. It stays in Tunnelblick.
                </p>
                <div className="actions">
                  {vpn.configurations.length > 1 && (
                    <label>
                      VPN configuration{' '}
                      <select value={vpnConfig} onChange={(e) => setVpnConfig(e.target.value)} disabled={vpnBusy}>
                        {vpn.configurations.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button type="button" className="btn primary" onClick={() => void connectVpn()} disabled={vpnBusy}>
                    {vpnBusy ? 'Waiting for Tunnelblick…' : `Connect VPN (${vpnConfig}) and sign in`}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>
                  {vpn.tunnelblickInstalled
                    ? 'Tunnelblick has no VPN configuration yet. Add the School of Informatics OpenVPN configuration (drop the .ovpn file on its menu bar icon), then come back.'
                    : 'Install Tunnelblick and the School of Informatics OpenVPN configuration once; after that this app connects it for you. Already on another VPN (e.g. the University VPN)? Connect it and press Connect again.'}
                </p>
                <button type="button" className="link" onClick={openVpnGuide}>
                  Open the Informatics VPN setup guide
                </button>
              </>
            )}
          </Notice>
        )}
        {status.state === 'connecting' && (
          <Notice tone="info">
            Authenticating… Prompts from SSH will appear in a dialog. The first sign-in after a while can take up to a
            minute while ICF starts your session.
          </Notice>
        )}

        <div className="actions">
          {connecting ? (
            <button type="button" className="btn" onClick={cancel}>
              Cancel
            </button>
          ) : (
            <button type="button" className="btn ghost" onClick={openDemo}>
              Explore demo data
            </button>
          )}
          <button type="submit" className="btn primary" disabled={connecting || locked || !profile}>
            {connecting ? 'Connecting…' : 'Connect'}
          </button>
        </div>
        {profile?.lastSuccessAt && (
          <p className="muted small">Last successful connection: {formatTime(profile.lastSuccessAt)}</p>
        )}
        {onHandbook && (
          <p className="muted small">
            New here, or stuck?{' '}
            <button type="button" className="link" onClick={onHandbook}>
              Read the handbook
            </button>
          </p>
        )}
      </form>

      {confirmForget && (
        <Dialog title="Forget saved password?" onClose={() => setConfirmForget(false)}>
          <p>This deletes the Keychain items for: {saved.join(', ')}. You will need to type your password next time.</p>
          <div className="actions">
            <button className="btn" onClick={() => setConfirmForget(false)} data-autofocus>
              Keep
            </button>
            <button
              className="btn danger"
              onClick={() => {
                setConfirmForget(false);
                void forget();
              }}
            >
              Delete from Keychain
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
