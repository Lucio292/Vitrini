import { useEffect, useState } from 'react';
import { Download, Smartphone, Share, MonitorDown, X, CheckCircle2 } from 'lucide-react';

export default function InstallAppButton() {
  const [promptEvent, setPromptEvent] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const update = () => setStandalone(media.matches || window.navigator.standalone === true);
    update();
    media.addEventListener?.('change', update);

    const onPrompt = (event) => {
      event.preventDefault();
      setPromptEvent(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      media.removeEventListener?.('change', update);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (standalone || installed) return null;

  const handleClick = async () => {
    if (promptEvent) {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice.catch(() => null);
      if (choice?.outcome === 'accepted') setInstalled(true);
      setPromptEvent(null);
      return;
    }
    setShowHelp(true);
  };

  return (
    <>
      <button
        type="button"
        className="button button--ghost button--sm install-button"
        onClick={handleClick}
        title="Baixar o app Vitrine no seu celular ou computador"
      >
        <Download size={16} /> <span>Baixar app</span>
      </button>

      {showHelp && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => event.target === event.currentTarget && setShowHelp(false)}
        >
          <div className="modal install-modal" role="dialog" aria-modal="true" aria-label="Como baixar o app Vitrine">
            <div className="modal-head">
              <h2><Download size={19} /> Baixar o app Vitrine</h2>
              <button className="icon-button" onClick={() => setShowHelp(false)} aria-label="Fechar"><X size={18} /></button>
            </div>
            <p className="muted install-intro">
              O Vitrine é um app instalável (PWA): fica na tela inicial do celular ou na área de trabalho, abre em tela cheia e continua funcionando mesmo com internet instável.
            </p>
            <div className="install-steps">
              <div className="install-step">
                <span className="install-step-icon"><Smartphone size={18} /></span>
                <div><strong>Android (Chrome)</strong><small>Menu ⋮ → “Instalar app” ou “Adicionar à tela inicial”.</small></div>
              </div>
              <div className="install-step">
                <span className="install-step-icon"><Share size={18} /></span>
                <div><strong>iPhone / iPad (Safari)</strong><small>Botão Compartilhar → “Adicionar à Tela de Início” → Adicionar.</small></div>
              </div>
              <div className="install-step">
                <span className="install-step-icon"><MonitorDown size={18} /></span>
                <div><strong>Computador (Chrome / Edge)</strong><small>Ícone de instalação na barra de endereço → “Instalar”.</small></div>
              </div>
            </div>
            <div className="install-note"><CheckCircle2 size={16} /> Grátis, atualiza sozinho e não ocupa espaço como um app comum.</div>
            <div className="modal-actions">
              <button className="button button--primary" onClick={() => setShowHelp(false)}>Entendi</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
