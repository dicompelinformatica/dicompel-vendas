import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangleIcon } from './components/icons';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    // Atualiza o estado para que a próxima renderização mostre a UI de fallback.
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Você também pode registrar o erro em um serviço de log de erros
    console.error("Erro capturado pelo Error Boundary:", error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      // Você pode renderizar qualquer UI de fallback personalizada
      return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-red-50 text-red-800 p-4">
          <div className="text-center bg-white p-8 rounded-lg shadow-xl border border-red-200 max-w-lg">
            <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100">
                <AlertTriangleIcon />
            </div>
            <h1 className="text-2xl font-bold mt-4">Ocorreu um erro inesperado.</h1>
            <p className="mt-2 text-red-600">A aplicação não pôde ser carregada corretamente.</p>
            <p className="mt-4 text-sm text-gray-600">
              Por favor, tente recarregar a página. Se o problema persistir, verifique o console do desenvolvedor (pressione F12) para mais detalhes técnicos.
            </p>
            <details className="mt-4 text-left">
                <summary className="cursor-pointer text-sm text-gray-500">Detalhes do erro</summary>
                <pre className="mt-2 p-2 bg-red-50 text-left text-xs rounded overflow-auto whitespace-pre-wrap">
                  {this.state.error?.toString()}
                </pre>
            </details>
            <button
              onClick={() => window.location.reload()}
              className="mt-6 w-full bg-red-600 text-white py-2 px-4 rounded-md hover:bg-red-700"
            >
              Recarregar a Página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
