import { useEffect, useState } from 'react';
import { Icon } from './Icon.js';
import { useI18n } from './i18n.js';
import './update-notice.css';

const updateCheckIntervalMs = 15 * 60 * 1000;

export function UpdateNotice() {
  const { t } = useI18n();
  const [version, setVersion] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'installing' | 'failed'>('idle');
  const [progress, setProgress] = useState(0);
  const canInstall = /Macintosh|Windows/.test(navigator.userAgent);

  function install() {
    if (state === 'installing') return;
    setProgress(0);
    setState('installing');
    window.proxy.installUpdate().then(installing => { if (!installing) setState('idle'); }).catch(() => setState('failed'));
  }

  useEffect(() => window.proxy.onUpdateProgress(setProgress), []);

  useEffect(() => {
    let active = true;
    let lastAnnouncedVersion: string | null = null;
    const check = () => {
      void window.proxy.checkForUpdate().then(update => {
        if (!active || !update || update === lastAnnouncedVersion) return;
        lastAnnouncedVersion = update;
        setVersion(update);
      }).catch(() => {});
    };
    check();
    const timer = window.setInterval(check, updateCheckIntervalMs);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return <div className="update-notice" aria-live="polite">
    {version && <>
      <button className="update-notice-link" disabled={state === 'installing'}
        onClick={canInstall ? install : () => { void window.proxy.openReleases().catch(() => {}); }}>
        <Icon name="import" />
        <span><strong>{t('updateAvailable', { version })}</strong><small>{t(state === 'installing' ? 'installingUpdate' : state === 'failed' ? 'updateFailed' : canInstall ? 'installUpdate' : 'openReleases')}</small></span>
      </button>
      <button className="icon-button" aria-label={t('dismissUpdate')} title={t('dismissUpdate')} onClick={() => setVersion(null)}>
        <Icon name="close" />
      </button>
      {state === 'installing' && <div className="update-notice-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)} style={{ inlineSize: `${progress * 100}%` }} />}
    </>}
  </div>;
}
