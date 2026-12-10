import { useState } from 'react';
import { AlertCircle, CheckCircle2, Lock } from 'lucide-react';
import { supabase } from '../../persistence/supabaseClient.js';
import { Button } from '../ui/Button.jsx';

function translateAuthError(message = '') {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme o link enviado ao seu e-mail antes de entrar.';
  }
  if (lower.includes('user already registered')) {
    return 'Este e-mail já possui uma conta cadastrada. Use a aba Entrar.';
  }
  if (lower.includes('password should be at least')) {
    return 'A senha deve ter pelo menos 6 caracteres.';
  }
  return message || 'Não foi possível concluir a autenticação.';
}

export function AuthGate({ onUseLocalOnly }) {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || !supabase) return;

    setError('');
    setInfo('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Informe seu e-mail e sua senha.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });
        if (signUpError) {
          setError(translateAuthError(signUpError.message));
          return;
        }
        if (!data.session) {
          setInfo(
            'Conta criada. Verifique sua caixa de entrada para confirmar o e-mail e depois faça login.'
          );
          setMode('signin');
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) {
          setError(translateAuthError(signInError.message));
        }
      }
    } catch (err) {
      setError(translateAuthError(err?.message));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-brand-ivory text-brand-black flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[420px] rounded-[8px] border border-brand-stone bg-brand-white shadow-[0_8px_28px_rgba(13,13,13,0.06)] overflow-hidden">
        {/* Topo escuro GDS */}
        <div className="dark-surface bg-brand-black px-6 py-5 text-brand-ivory flex items-center justify-between">
          <div className="flex items-baseline gap-1.5 select-none">
            <span className="font-heading text-[20px] font-extrabold tracking-[-0.04em]">
              GDS
            </span>
            <span aria-hidden="true" className="inline-block h-1.5 w-1.5 bg-brand-accent" />
            <span className="text-[14px] text-brand-stone">Digital</span>
          </div>
          <span className="editorial-label text-[10px] text-brand-muted-dark border border-brand-dark-border rounded-[4px] px-1.5 py-0.5 leading-none">
            CRM
          </span>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <h1 className="font-heading text-[22px] font-extrabold tracking-[-0.03em] text-brand-black">
              {mode === 'signin' ? 'Acessar GDS CRM' : 'Criar conta de acesso'}
            </h1>
            <p className="mt-1 text-[13px] text-brand-muted">
              Seus leads, histórico e indicadores ficam protegidos e sincronizados no Supabase.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Modo de autenticação"
            className="grid grid-cols-2 rounded-[6px] border border-brand-stone bg-brand-ivory/60 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => {
                setMode('signin');
                setError('');
                setInfo('');
              }}
              className={`h-9 rounded-[4px] text-[13px] font-semibold transition-colors cursor-pointer ${
                mode === 'signin'
                  ? 'bg-brand-black text-brand-ivory'
                  : 'text-brand-graphite hover:text-brand-black'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setError('');
                setInfo('');
              }}
              className={`h-9 rounded-[4px] text-[13px] font-semibold transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-brand-black text-brand-ivory'
                  : 'text-brand-graphite hover:text-brand-black'
              }`}
            >
              Criar conta
            </button>
          </div>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2.5 text-[13px] text-status-error"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {info ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-[6px] border border-[#B7DFC7] bg-[#ECF6F0] px-3 py-2.5 text-[13px] text-status-success"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{info}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="auth-email"
                className="block text-[13px] font-medium text-brand-black"
              >
                E-mail
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contato@gdsdigital.com.br"
                className="mt-1.5 h-11 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[15px] text-brand-black focus:border-brand-black focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-[13px] font-medium text-brand-black"
              >
                Senha
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="mt-1.5 h-11 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[15px] text-brand-black focus:border-brand-black focus:outline-none"
              />
            </div>

            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
              <Lock className="h-4 w-4" strokeWidth={1.75} />
              <span>
                {submitting
                  ? 'Conectando...'
                  : mode === 'signin'
                    ? 'Entrar no CRM'
                    : 'Criar conta e continuar'}
              </span>
            </Button>
          </form>

          {onUseLocalOnly ? (
            <div className="border-t border-brand-stone pt-4 text-center">
              <button
                type="button"
                onClick={onUseLocalOnly}
                className="text-[13px] text-brand-muted underline decoration-brand-stone underline-offset-2 hover:text-brand-black cursor-pointer"
              >
                Continuar apenas no modo local deste navegador (IndexedDB)
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
