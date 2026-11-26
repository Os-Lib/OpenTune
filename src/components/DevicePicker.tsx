import { useState, useEffect } from 'react';
import {
  Cast,
  Check,
  Edit2,
  Monitor,
  Radio,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { useConnectStore } from '../services/connect';
import { usePlayer } from '../store/player';
import { useT } from '../i18n';
import './DevicePicker.css';

interface Props {
  variant?: 'topbar' | 'fullplayer';
}

function getKindIcon(kind: 'desktop' | 'phone' | 'tablet', size = 20) {
  if (kind === 'phone') return <Smartphone size={size} />;
  if (kind === 'tablet') return <Tablet size={size} />;
  return <Monitor size={size} />;
}

export function DevicePicker({ variant = 'topbar' }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [tempName, setTempName] = useState('');

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open]);

  const {
    deviceId,
    deviceName,
    deviceKind,
    devices,
    controllingDeviceId,
    setDeviceName,
    controlDevice,
    stopControlling,
    transferHere,
    sendToDevice,
  } = useConnectStore();

  const isPlayingLocal = usePlayer((s) => s.isPlaying);
  const currentTrack = usePlayer((s) => s.queue[s.index]);

  const controlledDevice = devices.find((d) => d.deviceId === controllingDeviceId);
  const otherDevices = devices.filter((d) => d.deviceId !== deviceId);

  const handleStartRename = () => {
    setTempName(deviceName);
    setEditingName(true);
  };

  const handleSaveRename = () => {
    if (tempName.trim()) setDeviceName(tempName.trim());
    setEditingName(false);
  };

  return (
    <>
      <button
        className={`icon-btn ${controllingDeviceId ? 'is-active' : ''} ${variant === 'fullplayer' ? 'fpm__icon' : ''}`}
        onClick={() => setOpen(true)}
        aria-label={t.connectTitle}
        title={controllingDeviceId ? t.playingOn(controlledDevice?.name || t.activeDevice) : t.connectButton}
        style={controllingDeviceId ? { color: 'var(--accent, #fa2d48)' } : undefined}
      >
        <Cast size={variant === 'fullplayer' ? 22 : 18} />
      </button>

      {open && (
        <div className="device-picker-backdrop" onClick={() => setOpen(false)} role="dialog" aria-modal="true">
          <div className="device-picker" onClick={(e) => e.stopPropagation()}>
            <div className="dp-header">
              <span className="dp-header__title">{t.connectTitle}</span>
              <button className="dp-header__close" onClick={() => setOpen(false)} aria-label={t.close}>
                <X size={20} />
              </button>
            </div>

            {controllingDeviceId && (
              <div className="dp-banner">
                <Radio size={16} />
                <span>{t.remoteMode}: <strong>{controlledDevice?.name || t.activeDevice}</strong></span>
              </div>
            )}

            <div className="dp-content">
              {/* THIS DEVICE */}
              <div>
                <div className="dp-section-title">{t.thisDevice}</div>
                <div className={`dp-card ${!controllingDeviceId ? 'is-active' : ''}`}>
                  <div className="dp-card__main">
                    <div className="dp-card__icon">{getKindIcon(deviceKind)}</div>
                    <div className="dp-card__info">
                      <div className="dp-card__name">
                        {editingName ? (
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <input
                              className="dp-rename-input"
                              value={tempName}
                              placeholder={t.deviceNamePlaceholder}
                              onChange={(e) => setTempName(e.target.value)}
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveRename();
                                if (e.key === 'Escape') {
                                  e.stopPropagation();
                                  setEditingName(false);
                                }
                              }}
                            />
                            <button className="dp-btn dp-btn--primary" style={{ padding: '2px 8px' }} onClick={handleSaveRename}>
                              <Check size={14} />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span>{deviceName}</span>
                            <button
                              style={{ background: 'none', border: 'none', color: 'var(--text-2)', cursor: 'pointer', padding: 2 }}
                              onClick={handleStartRename}
                              title={t.renameDevice}
                              aria-label={t.renameDevice}
                            >
                              <Edit2 size={13} />
                            </button>
                          </>
                        )}
                      </div>
                      <div className="dp-card__status">
                        {!controllingDeviceId
                          ? isPlayingLocal && currentTrack
                            ? `${t.playingOn(deviceName)}: ${currentTrack.title}`
                            : t.localMode
                          : t.listeningOn}
                      </div>
                    </div>
                  </div>

                  {controllingDeviceId && (
                    <div className="dp-card__actions">
                      <button
                        className="dp-btn dp-btn--danger"
                        onClick={() => stopControlling()}
                      >
                        {t.disconnected}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* ALTRI DISPOSITIVI */}
              <div>
                <div className="dp-section-title">{t.otherDevices} ({otherDevices.length})</div>
                {otherDevices.length === 0 ? (
                  <div className="dp-empty">
                    {t.noOtherDevices}<br /><br />
                    {t.connectSubtitle} ({typeof window !== 'undefined' ? window.location.origin : ''})
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {otherDevices.map((dev) => {
                      const isTarget = controllingDeviceId === dev.deviceId;
                      const hasTrack = dev.state?.track;
                      const isPlaying = dev.state?.isPlaying;

                      return (
                        <div key={dev.deviceId} className={`dp-card ${isTarget ? 'is-active' : ''}`}>
                          <div className="dp-card__main">
                            <div className="dp-card__icon">{getKindIcon(dev.kind)}</div>
                            <div className="dp-card__info">
                              <div className="dp-card__name">{dev.name}</div>
                              <div className="dp-card__status ellipsis">
                                {hasTrack
                                  ? `${isPlaying ? '▶' : '⏸'} ${dev.state?.track?.title} · ${dev.state?.track?.artistName}`
                                  : t.notPlaying}
                              </div>
                            </div>
                          </div>

                          <div className="dp-card__actions">
                            {isTarget ? (
                              <button
                                className="dp-btn dp-btn--danger"
                                onClick={() => stopControlling()}
                              >
                                {t.disconnected}
                              </button>
                            ) : (
                              <button
                                className="dp-btn dp-btn--primary"
                                onClick={() => controlDevice(dev.deviceId)}
                              >
                                {t.controlDevice}
                              </button>
                            )}

                            {isPlayingLocal && currentTrack && !isTarget && (
                              <button
                                className="dp-btn dp-btn--secondary"
                                onClick={() => sendToDevice(dev.deviceId)}
                              >
                                {t.play} → {dev.name}
                              </button>
                            )}

                            {hasTrack && !isTarget && (
                              <button
                                className="dp-btn dp-btn--secondary"
                                onClick={() => transferHere(dev.deviceId)}
                              >
                                {t.switchHere}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
