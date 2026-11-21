import { useEffect, useMemo, useState } from 'react';
import { ContestState, RemoteContestSummary } from '../../types/contest';
import { RulesModal } from '../RulesModal';
import { TvIcon } from '../Icons';
import { IS_SANDBOX } from '../../services/contestStore';
import styles from './LoginView.module.css';

interface LoginViewProps {
  contests: ContestState[];
  remoteContests?: RemoteContestSummary[];
  initialError?: string | null;
  activeContestId: string;
  onSelectContest: (contestId: string) => void;
  onLoginWithCode: (code: string, contestId?: string) => Promise<{ success: boolean; error?: string }>;
  onLoginAsTV: (contestId?: string) => void;
}

const STEPS = [
  { number: '01', title: 'Sorteo', detail: 'Se fija el orden de salida con antelación.' },
  { number: '02', title: 'Cata', detail: 'Cada tapa sale en la TV en su turno, con su ficha.' },
  { number: '03', title: 'Gala', detail: 'Los puntos se revelan votante a votante, en directo.' }
];

export function LoginView({
  contests,
  remoteContests,
  initialError,
  activeContestId,
  onSelectContest,
  onLoginWithCode,
  onLoginAsTV
}: LoginViewProps) {
  const [code, setCode] = useState('');
  const [selectedContestId, setSelectedContestId] = useState(activeContestId);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError ?? null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRulesOpen, setIsRulesOpen] = useState(false);

  // Contests cached on this device + contests announced by the cloud registry
  const contestOptions = useMemo(() => {
    const loadedIds = new Set(contests.map((c) => c.id));
    const loaded = contests.map((c) => ({
      id: c.id,
      label: `${c.title} · ${c.members.length} participantes`,
      pending: false
    }));
    const pending = (remoteContests || [])
      .filter((r) => !loadedIds.has(r.id))
      .map((r) => ({
        id: r.id,
        label: `${r.title}${r.participantsCount ? ` · ${r.participantsCount} participantes` : ''}`,
        pending: true
      }));
    return [...loaded, ...pending];
  }, [contests, remoteContests]);

  useEffect(() => {
    if (contestOptions.length > 0 && !contestOptions.some((o) => o.id === selectedContestId)) {
      setSelectedContestId(contestOptions[0].id);
    }
  }, [contestOptions, selectedContestId]);

  const selectedOption = contestOptions.find((o) => o.id === selectedContestId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) {
      setErrorMsg('Escribe tu código de acceso.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await onLoginWithCode(code.trim(), selectedContestId || undefined);
      if (!res.success) {
        setErrorMsg(res.error || 'Ese código no abre ningún concurso.');
      } else {
        setErrorMsg(null);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleContestChange = (newId: string) => {
    setSelectedContestId(newId);
    onSelectContest(newId);
    setErrorMsg(null);
  };

  return (
    <div className={styles.authContainer}>
      {/* La gala, explicada en una columna: solo en pantallas anchas */}
      <aside className={styles.editorial}>
        <div className={styles.editorialTop}>
          <div className={styles.editorialBrand}>
            <span className={styles.editorialMark}>ET</span>
            <span className={styles.editorialWordmark}>EuroTapa</span>
          </div>
        </div>

        <div className={styles.editorialBody}>
          <span className={styles.editorialKicker}>Concurso de tapas entre amigos</span>
          <h2 className={styles.editorialTitle}>
            Se cocina en casa.
            <br />
            Se vota en el móvil.
            <br />
            Se canta en el salón.
          </h2>
          <p className={styles.editorialLead}>
            Cada persona reparte sus puntos desde el móvil y la pantalla grande los va revelando uno a
            uno, como en la gala de Eurovisión.
          </p>

          <ol className={styles.steps}>
            {STEPS.map((step) => (
              <li key={step.number} className={styles.step}>
                <span className={styles.stepNumber}>{step.number}</span>
                <span className={styles.stepText}>
                  <strong>{step.title}</strong>
                  <span>{step.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className={styles.editorialFoot}>
          <span className={styles.editorialFootMark}>Móvil para votar</span>
          <span className={styles.editorialFootMark}>TV para la gala</span>
        </div>
      </aside>

      <main className={styles.panel}>
        <div className={styles.authCard}>
          <header className={styles.brandHeader}>
            <div className={styles.brandLogo}>ET</div>
            <div>
              <h1 className={styles.title}>Acceso al concurso</h1>
              <p className={styles.subtitle}>Entra con el código que te ha llegado por WhatsApp</p>
            </div>
          </header>

          <div className={styles.contestPicker}>
            <span className={styles.contestPickerLabel}>Concurso</span>
            {contestOptions.length > 1 ? (
              <select
                className={styles.contestSelect}
                value={selectedContestId}
                onChange={(e) => handleContestChange(e.target.value)}
              >
                {contestOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                    {o.pending ? ' — se cargará al entrar' : ''}
                  </option>
                ))}
              </select>
            ) : (
              <span className={styles.contestName}>{selectedOption ? selectedOption.label : 'EuroTapa 2026'}</span>
            )}
          </div>

          <form onSubmit={handleSubmit} className={styles.form}>
            <div className={styles.pinInputWrapper}>
              <div className={styles.pinLabel}>
                <span className="label">Tu código</span>
                <span className={styles.pinHint}>4 dígitos</span>
              </div>

              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                className={styles.pinInput}
                placeholder="••••"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                aria-label="Código de acceso"
                autoFocus
                required
              />
            </div>

            {errorMsg && (
              <p className={styles.errorMsg} role="alert">
                {errorMsg}
              </p>
            )}

            <button type="submit" className={`btn btn-primary ${styles.submitBtn}`} disabled={isSubmitting}>
              {isSubmitting ? 'Entrando…' : 'Entrar'}
              <svg className="icon" viewBox="0 0 24 24">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>

            <div className={styles.divider}>o abre la pantalla</div>

            <div className={styles.secondaryOptions}>
              <button
                type="button"
                className={`btn btn-secondary ${styles.tvBtn}`}
                onClick={() => onLoginAsTV(selectedContestId)}
                title="Abrir la pantalla grande para el televisor o proyector del salón"
              >
                <TvIcon />
                Modo TV
              </button>

              <button
                type="button"
                className={`btn btn-secondary ${styles.rulesBtn}`}
                onClick={() => setIsRulesOpen(true)}
                title="Cómo funciona el concurso y cómo se vota"
              >
                Cómo funciona
              </button>
            </div>
          </form>

          {/* Hints for demo testing: never shipped in the published build */}
          {import.meta.env.DEV && (
            <div className={styles.demoHints}>
              {IS_SANDBOX && (
                <div>
                  <strong>Modo pruebas:</strong> los datos viven solo en este navegador y no tocan los
                  concursos reales.
                </div>
              )}
              <div>
                <strong>Participantes:</strong> código personal (ej. <code>1001</code> Carlos,{' '}
                <code>1002</code> Marta, <code>1003</code> Javier).
              </div>
              <div>
                <strong>Organizador:</strong> el concurso de demostración abre con <code>9999</code>;
                cada concurso tiene su propio PIN.
              </div>
            </div>
          )}
        </div>
      </main>

      {isRulesOpen && <RulesModal onClose={() => setIsRulesOpen(false)} />}
    </div>
  );
}
