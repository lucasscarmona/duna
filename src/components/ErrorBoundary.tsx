import { Component, type ErrorInfo, type ReactNode } from 'react';
import { backupFileName, downloadText } from '../lib/download';
import { reportError } from '../lib/errors';
import { isChunkError, reloadForNewVersion, saveAndReload } from '../lib/reload';
import { exportJSON } from '../store/actions';

interface Props {
  children: ReactNode;
  /** Quando muda (ex.: a pessoa foi para outra tela), tenta mostrar de novo. */
  resetKey?: string;
  /** Tela inteira (o app todo quebrou) ou só a área da página. */
  full?: boolean;
}

interface State {
  error: Error | null;
  backupFailed: boolean;
}

/** Se uma tela quebrar, mostra um aviso com saída em vez de deixar a tela preta. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, backupFailed: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Pedaço do app de uma versão antiga: recarrega para pegar a nova.
    if (isChunkError(error) && reloadForNewVersion()) return;
    reportError(error, this.props.full ? 'app' : 'tela', info.componentStack ?? '');
  }

  componentDidUpdate(prev: Props): void {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null, backupFailed: false });
  }

  private backup = () => {
    try {
      downloadText(backupFileName(), exportJSON());
    } catch {
      this.setState({ backupFailed: true });
    }
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className={`grid place-items-center px-4 ${this.props.full ? 'min-h-dvh' : 'py-16'}`} role="alert">
        <div className="card grid max-w-[420px] gap-4 p-6 text-center">
          <h1 className="text-[18px] font-semibold">Algo deu errado nesta tela</h1>
          <p className="text-[14px] text-texto-2">
            Seus dados continuam salvos neste aparelho. Tente recarregar. Se acontecer de novo, baixe um backup por garantia; o erro já foi
            avisado para ser corrigido.
          </p>
          {this.state.backupFailed && <p className="text-[13px] text-brasa">Não foi possível montar o backup agora.</p>}
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={saveAndReload}
              className="inline-flex h-11 items-center rounded-xl border border-transparent bg-ouro px-4 text-[14.5px] font-semibold text-tinta hover:bg-ouro-claro"
            >
              Recarregar
            </button>
            <button
              type="button"
              onClick={this.backup}
              className="inline-flex h-11 items-center rounded-xl border border-linha bg-pedra-2 px-4 text-[14.5px] font-medium text-texto hover:bg-pedra-3"
            >
              Baixar backup
            </button>
            {!this.props.full && (
              <a
                href="#/"
                className="inline-flex h-11 items-center rounded-xl px-4 text-[14.5px] font-medium text-texto-2 hover:bg-pedra-2 hover:text-texto"
              >
                Ir para Hoje
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }
}
