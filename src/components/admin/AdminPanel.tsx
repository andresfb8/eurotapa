import { useEffect, useState } from 'react';
import { ContestState, GalaMode, Member, TvTheme, VoteModeSetting } from '../../types/contest';
import { effectiveVoteMode, teamsAreEvenlySized } from '../../utils/juries';
import { CreateContestModal } from './CreateContestModal';
import {
  buildParticipantLink,
  buildTvLink,
  getPublicAppBaseUrl,
  isLocalOrigin
} from '../../utils/appUrl';
import { membersOfTeam, teamLabel } from '../../utils/teams';
import {
  formatAllAccessMessages,
  formatParticipantAccessMessage,
  formatTastingScheduleForWhatsApp,
  formatVotingReminder
} from '../../utils/whatsappExport';
import { MASTER_PIN, isValidAdminPin, isValidPin } from '../../utils/pins';
import { formatDrawDate } from '../../utils/dates';
import { runAnimatedDraw } from '../../utils/draw';
import { CloudStatus } from '../../services/cloudStatus';
import type { PhotosStatus } from '../../services/contestStore';
import { ConfirmDialog } from '../ConfirmDialog';
import { AlertIcon, CheckIcon, ClipboardIcon, ClockIcon, LockIcon, PlusIcon, TrashIcon } from '../Icons';
import styles from './AdminPanel.module.css';

interface AdminPanelProps {
  state: ContestState;
  /** Cloud sync health: when a write fails, the phones are not seeing the changes. */
  cloudStatus?: CloudStatus;
  /** The photos are read apart from the contest: until they arrive, a missing one is not news. */
  photosStatus?: PhotosStatus;
  contests: ContestState[];
  onSelectContest: (contestId: string) => void;
  onCreateContest: (
    title: string,
    code?: string,
    adminPin?: string,
    teams?: { memberNames: string[] }[]
  ) => void;
  onDeleteContest: (contestId: string) => void;
  onAddTeam: (contestId: string, memberNames: string[]) => void;
  onRemoveTeam: (contestId: string, teamId: string) => void;
  /** Añade un cocinero más a una tapa existente (máximo 3 por tapa). */
  onAddMemberToTeam: (contestId: string, teamId: string, name: string) => { ok: boolean; error?: string };
  /** Saca a una persona de una tapa; la última no puede salir, para eso se borra la tapa. */
  onRemoveMemberFromTeam: (contestId: string, memberId: string) => { ok: boolean; error?: string };
  /** Corregir el nombre de una persona: no afecta al reparto, así que se permite siempre. */
  onRenameMember: (memberId: string, name: string) => void;
  onUpdateMemberPin: (memberId: string, pin: string) => void;
  onRegenerateMemberPin: (memberId: string) => void;
  onRemoveVote: (memberId: string) => void;
  onSetPhase: (phase: ContestState['phase']) => void;
  onSetGalaMode: (mode: GalaMode) => void;
  onSetTvTheme: (theme: TvTheme) => void;
  onSetVoteMode: (mode: VoteModeSetting) => void;
  onUpdateAdminPin: (pin: string) => void;
  onGenerateSchedule: (startTime: string, minutesPerTeam: number) => void;
  onClearSchedule: () => void;
  onReorder: (orderedIds: string[]) => void;
  onConfirmDraw: () => void;
  onSimulateVotes: () => void;
  onReset: () => void;
  onOpenTV?: () => void;
  onLogout?: () => void;
}

const PHASES: { key: ContestState['phase']; label: string }[] = [
  { key: 'CONFIGURACION', label: '1. Configuración' },
  { key: 'SORTEO', label: '2. Sorteo y Preparación' },
  { key: 'DEGUSTACION', label: '3. Degustación' },
  { key: 'VOTACION', label: '4. Votación Móvil' },
  { key: 'GALA_TV', label: '5. Gala en Vivo' },
  { key: 'PODIO', label: '6. Podio Final' }
];

const VOTE_MODES: { key: VoteModeSetting; label: string }[] = [
  { key: 'auto', label: 'Automático' },
  { key: 'individual', label: 'Individual' },
  { key: 'team', label: 'Combinado por equipo' }
];

const TV_THEMES: { key: TvTheme; label: string; description: string }[] = [
  {
    key: 'dark',
    label: 'Plató (oscuro)',
    description: 'Fondo carbón, el aspecto por defecto. Las cifras y las fotos brillan y la sala puede estar a media luz.'
  },
  {
    key: 'light',
    label: 'Papel (claro)',
    description: 'Fondo hueso cálido. Aguanta mejor el contraste si vais a tener todas las luces encendidas.'
  }
];

const GALA_MODES: { key: GalaMode; label: string; description: string }[] = [
  {
    key: 'CLASICA',
    label: 'Clásica — uno a uno',
    description: 'Cada punto de cada jurado se revela con un clic, del más bajo a la puntuación máxima.'
  },
  {
    key: 'DRAMATICA',
    label: 'Dramática — Reparto rápido + Top 3',
    description: 'Los puntos bajos se entregan todos de golpe con un clic y después el Top 3 se revela uno a uno.'
  },
  {
    key: 'MAXIMA',
    label: 'Solo la máxima',
    description: 'Reparto rápido de los puntos bajos en un clic y después se revela únicamente la puntuación máxima.'
  },
  {
    key: 'DIRECTA',
    label: 'Directa — todo de golpe',
    description: 'El voto completo de cada jurado se entrega con un solo clic. Ideal si la gala va con prisa.'
  }
];

interface MemberRowProps {
  member: Member;
  hasVoted: boolean;
  /** Reopening only makes sense while the ballot is open: during the gala it would delete the vote. */
  canReopenVote: boolean;
  /** Añadir o quitar cocineros cambia cuántos votos recibe una tapa: se bloquea con la primera papeleta. */
  canEditComposition: boolean;
  /** Una tapa necesita al menos una persona: la última no puede salir. */
  canRemove: boolean;
  takenPins: Set<string>;
  copiedMemberId: string | null;
  onCopyLink: (member: Member) => void;
  onSavePin: (memberId: string, pin: string) => void;
  onRegeneratePin: (memberId: string) => void;
  onRemoveVote: (member: Member) => void;
  onRename: (memberId: string, name: string) => void;
  onRemove: (member: Member) => void;
}

function MemberRow({
  member,
  hasVoted,
  canReopenVote,
  canEditComposition,
  canRemove,
  takenPins,
  copiedMemberId,
  onCopyLink,
  onSavePin,
  onRegeneratePin,
  onRemoveVote,
  onRename,
  onRemove
}: MemberRowProps) {
  const [pinDraft, setPinDraft] = useState(member.pin);
  const [nameDraft, setNameDraft] = useState(member.name);

  useEffect(() => {
    setPinDraft(member.pin);
  }, [member.pin]);

  useEffect(() => {
    setNameDraft(member.name);
  }, [member.name]);

  const commitName = () => {
    const clean = nameDraft.trim();
    if (!clean || clean === member.name) {
      setNameDraft(member.name);
      return;
    }
    onRename(member.id, clean);
  };

  const commitPin = () => {
    const clean = pinDraft.trim();
    if (clean === member.pin) return;
    if (!isValidPin(clean)) {
      alert('El PIN debe ser un código de 4 dígitos.');
      setPinDraft(member.pin);
      return;
    }
    if (takenPins.has(clean)) {
      alert(`El PIN ${clean} ya está en uso por otra persona de este concurso.`);
      setPinDraft(member.pin);
      return;
    }
    onSavePin(member.id, clean);
  };

  const isCopied = copiedMemberId === member.id;

  const removeTitle = canRemove
    ? `Quitar a ${member.name} de esta tapa`
    : canEditComposition
    ? 'Una tapa necesita al menos una persona: para dejarla sin cocineros, borra la tapa entera.'
    : 'Ya hay votos sellados: reinicia la votación para cambiar quién cocina.';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        padding: '8px 0',
        borderTop: '1px solid var(--border-subtle)'
      }}
    >
      {/* Nombre y estado; el borrado vive aquí, junto a la persona */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
        <input
          type="text"
          className="input"
          value={nameDraft}
          maxLength={40}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              (e.target as HTMLInputElement).blur();
            }
          }}
          aria-label={`Nombre de ${member.name}`}
          title="Nombre (editable: corrige erratas o añade apellidos)"
          style={{ flex: '1 1 auto', minWidth: 0, padding: '4px 8px', fontSize: '13px', fontWeight: 500 }}
        />

        <span className={`badge ${hasVoted ? 'badge-green' : 'badge-neutral'}`} style={{ fontSize: '9.5px' }}>
          {hasVoted ? 'Ya votó' : 'Sin votar'}
        </span>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ flexShrink: 0, minHeight: 28, width: 30, padding: 0, color: 'var(--state-danger)' }}
          onClick={() => onRemove(member)}
          disabled={!canRemove}
          title={removeTitle}
          aria-label={removeTitle}
        >
          <TrashIcon />
        </button>
      </div>

      {/* PIN y accesos de esta persona */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        <input
          type="text"
          className="input mono"
          value={pinDraft}
          maxLength={4}
          inputMode="numeric"
          onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
          onBlur={commitPin}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              (e.target as HTMLInputElement).blur();
            }
          }}
          title="PIN personal (editable)"
          aria-label={`PIN de ${member.name}`}
          style={{ width: '58px', flexShrink: 0, padding: '3px 6px', fontSize: '12px', textAlign: 'center' }}
        />

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ fontSize: '11px', padding: '3px 8px' }}
          onClick={() => onCopyLink(member)}
          title="Copiar el mensaje para WhatsApp con su código y su enlace"
        >
          {isCopied ? <CheckIcon /> : <ClipboardIcon />}
          {isCopied ? 'Copiado' : 'Mensaje'}
        </button>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ fontSize: '11px', padding: '3px 8px' }}
          onClick={() => onRegeneratePin(member.id)}
          title="Generar un PIN nuevo para esta persona"
          aria-label={`Generar un PIN nuevo para ${member.name}`}
        >
          ↻ PIN
        </button>

        {hasVoted && canReopenVote && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '11px', padding: '3px 8px', color: 'var(--pastel-red-text)' }}
            onClick={() => onRemoveVote(member)}
            title="Borra su voto sellado para que pueda votar otra vez (solo durante la votación)"
          >
            Reabrir voto
          </button>
        )}
      </div>
    </div>
  );
}

export function AdminPanel({
  state,
  cloudStatus,
  photosStatus = 'ready',
  contests,
  onSelectContest,
  onCreateContest,
  onDeleteContest,
  onAddTeam,
  onRemoveTeam,
  onAddMemberToTeam,
  onRemoveMemberFromTeam,
  onRenameMember,
  onUpdateMemberPin,
  onRegenerateMemberPin,
  onRemoveVote,
  onSetPhase,
  onSetGalaMode,
  onSetTvTheme,
  onSetVoteMode,
  onUpdateAdminPin,
  onGenerateSchedule,
  onClearSchedule,
  onReorder,
  onConfirmDraw,
  onSimulateVotes,
  onReset,
  onOpenTV,
  onLogout
}: AdminPanelProps) {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTeamNames, setNewTeamNames] = useState('');
  /** Equipo al que se le está añadiendo una persona desde su tarjeta. */
  const [addingMemberTo, setAddingMemberTo] = useState<string | null>(null);
  const [newMemberName, setNewMemberName] = useState('');
  const [memberNotice, setMemberNotice] = useState<{ teamId: string; message: string } | null>(null);
  const [copiedMemberId, setCopiedMemberId] = useState<string | null>(null);
  const [isTvLinkCopied, setIsTvLinkCopied] = useState(false);
  const [isAllLinksCopied, setIsAllLinksCopied] = useState(false);
  const [isReminderCopied, setIsReminderCopied] = useState(false);
  const [isSimulateConfirmOpen, setIsSimulateConfirmOpen] = useState(false);
  const [scheduleStart, setScheduleStart] = useState('14:00');
  const [scheduleMinutes, setScheduleMinutes] = useState('15');
  const [isShuffling, setIsShuffling] = useState(false);
  const [adminPinDraft, setAdminPinDraft] = useState(state.adminPin);
  const [adminPinError, setAdminPinError] = useState<string | null>(null);

  useEffect(() => {
    setAdminPinDraft(state.adminPin);
    setAdminPinError(null);
  }, [state.id, state.adminPin]);

  const commitAdminPin = () => {
    const clean = adminPinDraft.trim();
    if (clean === state.adminPin) {
      setAdminPinError(null);
      return;
    }
    if (!isValidAdminPin(clean)) {
      setAdminPinError('El PIN de organizador debe tener entre 4 y 8 dígitos.');
      return;
    }
    if (state.members.some((m) => m.pin === clean)) {
      setAdminPinError('Ese PIN ya es el de un participante de este concurso.');
      return;
    }
    setAdminPinError(null);
    onUpdateAdminPin(clean);
  };
  const [isRedrawConfirmOpen, setIsRedrawConfirmOpen] = useState(false);
  const [isOrderCopied, setIsOrderCopied] = useState(false);

  const totalTeams = state.teams.length;
  const totalMembers = state.members.length;
  const votesReceivedCount = Object.keys(state.votes).length;
  // Once a ballot is sealed the roster and the vote mode are frozen: changing them would make
  // the points already handed out mean something different.
  const hasVotes = votesReceivedCount > 0;

  const isLocal = isLocalOrigin();
  const publicBaseUrl = getPublicAppBaseUrl();

  const profilesReadyCount = state.teams.filter(
    (t) => !!t.dishName && !!t.photoUrl && t.ingredients.length > 0
  ).length;

  const sortedTeams = [...state.teams].sort((a, b) => a.tastingOrder - b.tastingOrder);
  const pendingMembers = state.members.filter((m) => !state.votes[m.id]);
  const hasSchedule = state.teams.some((t) => !!t.tastingTime);
  const voteModeSetting: VoteModeSetting = state.voteMode ?? 'auto';
  const voteMode = effectiveVoteMode(state.teams, state.members, state.voteMode);
  const evenTeams = teamsAreEvenlySized(state.teams, state.members);
  const galaMode: GalaMode = state.galaMode ?? 'CLASICA';

  const handleAddTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasVotes) {
      alert('Ya hay votos sellados. Reinicia la votación antes de añadir o quitar equipos.');
      return;
    }
    const names = newTeamNames
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean);

    if (names.length === 0) return;
    if (names.length > 3) {
      alert('Un equipo puede tener como máximo 3 personas. Se usarán las 3 primeras.');
    }
    onAddTeam(state.id, names.slice(0, 3));
    setNewTeamNames('');
  };

  /** Abre el formulario de «+ persona» dentro de una tapa concreta. */
  const openAddMember = (teamId: string) => {
    setAddingMemberTo(teamId);
    setNewMemberName('');
    setMemberNotice(null);
  };

  const cancelAddMember = () => {
    setAddingMemberTo(null);
    setNewMemberName('');
  };

  const handleAddMember = (e: React.FormEvent, teamId: string) => {
    e.preventDefault();
    const result = onAddMemberToTeam(state.id, teamId, newMemberName);
    if (!result.ok) {
      setMemberNotice({ teamId, message: result.error ?? 'No se pudo añadir a esa persona.' });
      return;
    }
    setAddingMemberTo(null);
    setNewMemberName('');
    setMemberNotice(null);
  };

  const handleRemoveMember = (teamId: string, member: Member) => {
    const result = onRemoveMemberFromTeam(state.id, member.id);
    if (!result.ok) {
      setMemberNotice({ teamId, message: result.error ?? 'No se pudo quitar a esa persona.' });
      return;
    }
    setMemberNotice(null);
  };

  const handleCopyTvLink = () => {    const link = buildTvLink(state.id);
    navigator.clipboard.writeText(link).then(() => {
      setIsTvLinkCopied(true);
      setTimeout(() => setIsTvLinkCopied(false), 2500);
    }).catch(() => {
      prompt('Copia este enlace para abrir la pantalla de TV en otro dispositivo:', link);
    });
  };

  const handleCopyParticipantLink = (member: Member) => {
    const message = formatParticipantAccessMessage(
      state.title,
      member.name,
      member.pin,
      buildParticipantLink(state.id)
    );
    navigator.clipboard.writeText(message).then(() => {
      setCopiedMemberId(member.id);
      setTimeout(() => setCopiedMemberId(null), 2500);
    }).catch(() => {
      prompt(`Copia este mensaje y envíalo a ${member.name}:`, message);
    });
  };

  const handleCopyAllLinks = () => {
    const link = buildParticipantLink(state.id);
    const text = formatAllAccessMessages(
      state.title,
      state.members.map((m) => ({ name: m.name, pin: m.pin })),
      () => link
    );
    navigator.clipboard.writeText(text).then(() => {
      setIsAllLinksCopied(true);
      setTimeout(() => setIsAllLinksCopied(false), 2500);
    }).catch(() => {
      prompt('Copia los accesos (nombre, código y enlace):', text);
    });
  };

  const handleCopyReminder = () => {
    const text = formatVotingReminder(
      state.title,
      pendingMembers.map((m) => m.name),
      // The reminder points at the contest, so nobody has to pick it from the list
      buildParticipantLink(state.id)
    );
    navigator.clipboard.writeText(text).then(() => {
      setIsReminderCopied(true);
      setTimeout(() => setIsReminderCopied(false), 2500);
    }).catch(() => {
      prompt('Copia el recordatorio para el grupo:', text);
    });
  };

  const handleRemoveVote = (member: Member) => {
    if (
      window.confirm(
        `¿Reabrir el voto de ${member.name}? Se borra su papeleta y podrá volver a votar mientras la fase siga siendo "Votación".`
      )
    ) {
      onRemoveVote(member.id);
    }
  };

  const handleDraw = () => {
    setIsRedrawConfirmOpen(false);
    setIsShuffling(true);
    runAnimatedDraw(
      state.teams.map((t) => t.id),
      onReorder,
      () => {
        setIsShuffling(false);
        onConfirmDraw();
      }
    );
  };

  const handleMoveTurn = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sortedTeams.length) return;
    const ids = sortedTeams.map((t) => t.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    onReorder(ids);
  };

  const handleCopyOrder = () => {
    const text = formatTastingScheduleForWhatsApp(state.title, sortedTeams, state.members);
    navigator.clipboard.writeText(text).then(() => {
      setIsOrderCopied(true);
      setTimeout(() => setIsOrderCopied(false), 2500);
    }).catch(() => {
      prompt('Copia el orden de salida para el grupo:', text);
    });
  };

  const handleGenerateSchedule = () => {
    const minutes = parseInt(scheduleMinutes, 10);
    if (isNaN(minutes) || minutes <= 0 || minutes > 240) {
      alert('Indica los minutos entre turnos (1 a 240).');
      return;
    }
    if (!/^\d{1,2}:\d{2}$/.test(scheduleStart.trim())) {
      alert('Indica una hora de inicio válida, por ejemplo 14:00.');
      return;
    }
    onGenerateSchedule(scheduleStart.trim(), minutes);
  };

  return (
    <div className={styles.adminContainer}>
      {/* Top Bar with Multi-Contest Switcher & Session Controls */}
      <div
        className="card"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--border-color)'
        }}
      >
        <div className="flex items-center justify-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ minWidth: 0 }}>
            <div className="flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
              <span className="badge badge-green">Superadmin</span>
              {state.isSimulation && (
                <span className="badge badge-yellow" title="Los votos actuales son de prueba, no de los participantes">
                  Simulación
                </span>
              )}
              <label className="badge badge-neutral" style={{ gap: '6px' }} title="PIN para entrar al panel de este concurso (editable)">
                PIN de organizador:
                <input
                  type="text"
                  inputMode="numeric"
                  className="input mono"
                  maxLength={8}
                  value={adminPinDraft}
                  onChange={(e) => setAdminPinDraft(e.target.value.replace(/\D/g, ''))}
                  onBlur={commitAdminPin}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  style={{ width: '84px', padding: '2px 6px', fontSize: '12px', textAlign: 'center' }}
                />
              </label>
              {state.code && <span className="badge badge-blue">Código: {state.code}</span>}
            </div>
            <h1 style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, fontSize: '2.1rem', letterSpacing: '-0.015em', marginTop: '8px', overflowWrap: 'anywhere' }}>{state.title}</h1>
          </div>

          <div className="flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
            {onOpenTV && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onOpenTV}
                title="Ver la pantalla de TV con tus controles de organizador"
              >
                Modo TV
              </button>
            )}

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleCopyTvLink}
              title="Copia el enlace de la pantalla pública: se abre sin PIN y no tiene controles"
            >
              {isTvLinkCopied && <CheckIcon />}
              {isTvLinkCopied ? 'Enlace TV Copiado' : 'Enlace TV'}
            </button>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsCreateModalOpen(true)}
            >
              <PlusIcon />
              Nuevo Concurso
            </button>

            {onLogout && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onLogout}
                title="Cerrar sesión de Superadmin"
              >
                Salir
              </button>
            )}
          </div>
        </div>

        {/* Multi-Contest Selector Strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            paddingTop: '12px',
            borderTop: '1px solid var(--border-subtle)'
          }}
        >
          <div className="flex items-center gap-2" style={{ flex: '1 1 240px', minWidth: 0, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)' }}>
              Administrar concurso:
            </span>
            <select
              className="input"
              style={{ padding: '6px 12px', fontSize: '13px', width: 'auto', flex: '1 1 160px', minWidth: 0, maxWidth: '320px' }}
              value={state.id}
              onChange={(e) => onSelectContest(e.target.value)}
            >
              {contests.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.teams.length} tapas - {c.members.length} personas - {c.phase})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            {contests.length > 1 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ color: 'var(--pastel-red-text)' }}
                onClick={() => {
                  if (window.confirm(`¿Estás seguro de eliminar el concurso "${state.title}"? Esta acción no se puede deshacer.`)) {
                    onDeleteContest(state.id);
                  }
                }}
              >
                <TrashIcon />
                Eliminar Concurso
              </button>
            )}

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                if (window.confirm('¿Reiniciar las votaciones y fases de este concurso?')) {
                  onReset();
                }
              }}
            >
              Reiniciar Concurso
            </button>
          </div>
        </div>
      </div>

      {/* Organizer PIN warnings */}
      {(adminPinError || state.adminPin === MASTER_PIN) && (
        <div className="card" style={{ backgroundColor: 'var(--state-warn-bg)', borderColor: 'color-mix(in srgb, var(--state-warn) 32%, transparent)' }}>
          <div className="flex items-center gap-3">
            <AlertIcon style={{ width: '18px', height: '18px', color: 'var(--state-warn)', flexShrink: 0 }} />
            <div style={{ fontSize: '13px', color: 'var(--state-warn)' }}>
              {adminPinError ? (
                <strong>{adminPinError}</strong>
              ) : (
                <>
                  <strong>Este concurso usa el PIN por defecto ({MASTER_PIN}).</strong> Cualquiera que lo pruebe entra
                  como organizador: cámbialo arriba, en "PIN de organizador", y apúntalo. Es la única llave de este panel.
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cloud sync warning: the organizer must know when the phones are not receiving the changes */}
      {cloudStatus?.failing && (
        <div className="card" style={{ backgroundColor: 'var(--state-danger-bg)', borderColor: 'color-mix(in srgb, var(--state-danger) 32%, transparent)' }}>
          <div className="flex items-center gap-3">
            <AlertIcon style={{ width: '18px', height: '18px', color: 'var(--state-danger)', flexShrink: 0 }} />
            <div>
              <strong style={{ fontSize: '14px', color: 'var(--state-danger)' }}>
                Los cambios no están llegando a la nube
              </strong>
              <p style={{ fontSize: '13px', color: 'var(--pastel-red-text)', marginTop: '2px' }}>
                El sorteo, la fase y las fichas siguen aquí, pero los móviles de los participantes no los verán.
                Comprueba la conexión y recarga la página antes de seguir.
              </p>
              {cloudStatus.message && (
                <p className="mono" style={{ fontSize: '11px', color: 'var(--pastel-red-text)', marginTop: '4px', opacity: 0.85 }}>
                  {cloudStatus.message}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {photosStatus === 'error' && (
        <div className="card" style={{ backgroundColor: 'var(--state-warn-bg)' }}>
          <div className="flex items-center gap-3">
            <AlertIcon style={{ width: '18px', height: '18px', color: 'var(--state-warn)', flexShrink: 0 }} />
            <p style={{ fontSize: '13px' }}>
              No se han podido leer las fotos de las tapas desde la nube. Se siguen intentando cargar: los avisos de
              «Falta Foto» no son fiables hasta que lleguen.
            </p>
          </div>
        </div>
      )}

      {/* Local server notice */}
      {isLocal && (
        <div className="card" style={{ backgroundColor: 'var(--state-warn-bg)', borderColor: 'color-mix(in srgb, var(--state-warn) 32%, transparent)' }}>
          <div className="flex items-center gap-3">
            <AlertIcon style={{ width: '18px', height: '18px', color: 'var(--state-warn)', flexShrink: 0 }} />
            <div>
              <strong style={{ fontSize: '14px', color: 'var(--state-warn)' }}>
                Estás en un servidor local
              </strong>
              <p style={{ fontSize: '13px', color: 'var(--state-warn)', marginTop: '2px' }}>
                Los enlaces se generan con <span className="mono">{publicBaseUrl}</span>, así que sí funcionan en los móviles.
                Ten en cuenta que apuntan al sitio publicado: ejecuta <span className="mono">npm run build</span> y despliega
                para que los concursantes reciban la última versión.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Phase Switcher */}
      <div className="card">
        <h3 style={{ marginBottom: '12px' }}>Fase Actual del Concurso</h3>
        <div className={styles.phaseTabs}>
          {PHASES.map((p) => (
            <button
              key={p.key}
              className={`${styles.phaseTab} ${state.phase === p.key ? styles.phaseTabActive : ''}`}
              onClick={() => onSetPhase(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '10px' }}>
          Cambiar de fase actualiza al momento la pantalla de TV y los móviles. Al pasar a la degustación se empieza por el turno 1; al entrar en la gala la votación se cierra (quien no haya sellado su voto se queda fuera) y el revelado arranca de nuevo por el primer jurado.
        </p>
      </div>

      {/* Gala configuration */}
      <div className="card">
        <div className="flex items-center justify-between" style={{ marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <h3>Configuración de la Gala</h3>
          <span className="badge badge-yellow">Se puede cambiar en caliente</span>
        </div>
        <div className={styles.phaseTabs}>
          {GALA_MODES.map((m) => (
            <button
              key={m.key}
              className={`${styles.phaseTab} ${galaMode === m.key ? styles.phaseTabActive : ''}`}
              onClick={() => onSetGalaMode(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '10px' }}>
          {GALA_MODES.find((m) => m.key === galaMode)?.description}
        </p>

        <div style={{ fontSize: '13px', fontWeight: 600, margin: '16px 0 6px' }}>Tipo de voto</div>
        <div className={styles.phaseTabs}>
          {VOTE_MODES.map((m) => (
            <button
              key={m.key}
              className={`${styles.phaseTab} ${voteModeSetting === m.key ? styles.phaseTabActive : ''}`}
              onClick={() => onSetVoteMode(m.key)}
              disabled={hasVotes}
              title={hasVotes ? 'Ya hay votos sellados: reinicia la votación para cambiarlo' : undefined}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '10px' }}>
          {voteMode === 'individual'
            ? 'Individual: cada persona es un jurado y su voto cuenta tal cual. La gala tiene un jurado por persona.'
            : 'Combinado: los votos de cada equipo se funden en uno. La gala tiene un jurado por tapa.'}{' '}
          {voteModeSetting === 'auto' &&
            (evenTeams
              ? 'Se ha elegido solo porque todos los equipos tienen el mismo tamaño.'
              : 'Se ha elegido solo porque hay equipos de tamaños distintos.')}{' '}
          {hasVotes
            ? 'Ya hay votos sellados: el reparto queda congelado hasta que reinicies la votación.'
            : 'Se fija con el primer voto sellado.'}
        </p>
        {voteMode === 'individual' && !evenTeams && (
          <p className="badge badge-yellow" style={{ marginTop: '8px', textTransform: 'none', letterSpacing: 0, padding: '8px 12px', borderRadius: 'var(--radius-sm)', fontSize: '13px' }}>
            Hay equipos de tamaños distintos: con voto individual, las tapas con más cocineros reciben menos votos que las demás.
          </p>
        )}

        <div style={{ fontSize: '13px', fontWeight: 600, margin: '16px 0 6px' }}>Aspecto de la pantalla de TV</div>
        <div className={styles.phaseTabs}>
          {TV_THEMES.map((t) => (
            <button
              key={t.key}
              className={`${styles.phaseTab} ${(state.tvTheme ?? 'dark') === t.key ? styles.phaseTabActive : ''}`}
              onClick={() => onSetTvTheme(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '10px' }}>
          {TV_THEMES.find((t) => t.key === (state.tvTheme ?? 'dark'))?.description}
        </p>
      </div>

      {/* Metrics Grid */}
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Fichas de Equipo Listas
          </span>
          <div className={styles.statNumber}>
            {photosStatus === 'ready' ? profilesReadyCount : '…'} <span style={{ fontSize: '1.2rem', color: 'var(--text-muted)' }}>/ {totalTeams}</span>
          </div>
        </div>

        <div className={styles.statCard}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Votos Registrados
          </span>
          <div className={styles.statNumber}>
            {votesReceivedCount} <span style={{ fontSize: '1.2rem', color: 'var(--text-muted)' }}>/ {totalMembers}</span>
          </div>
        </div>

        <div className={styles.statCard}>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Estado de Gala
          </span>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.2rem', fontWeight: 700 }}>
            {state.phase === 'GALA_TV' ? `Jurado ${state.gala.currentVoterIndex + 1}` : state.phase}
          </div>
        </div>
      </div>

      {/* Sorteo & Schedule */}
      <div className="card">
        <div className="flex items-center justify-between" style={{ marginBottom: '4px', flexWrap: 'wrap', gap: '8px' }}>
          <h3>Sorteo y Horario de Turnos</h3>
          {state.drawDoneAt ? (
            <span className="badge badge-green">Orden oficial · sorteado el {formatDrawDate(state.drawDoneAt)}</span>
          ) : (
            <span className="badge badge-yellow">Sorteo pendiente</span>
          )}
        </div>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '14px' }}>
          Haz el sorteo cuando quieras, con antelación, para que los equipos conozcan su turno y preparen su tapa.
          Puedes sortear al azar o colocar los equipos a mano y fijar ese orden; después las flechas siguen sirviendo
          para cualquier imprevisto. Si quieres hacerlo en directo delante de todos, usa la pestaña "Ver TV".
        </p>

        <div className="flex items-center gap-2" style={{ flexWrap: 'wrap', marginBottom: '12px' }}>
          {state.drawDoneAt ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setIsRedrawConfirmOpen(true)}
              disabled={isShuffling}
            >
              {isShuffling ? 'Sorteando...' : 'Repetir sorteo'}
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleDraw} disabled={isShuffling}>
                {isShuffling ? 'Sorteando...' : 'Realizar sorteo aleatorio'}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onConfirmDraw} disabled={isShuffling}>
                Fijar este orden sin sortear
              </button>
            </>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyOrder}>
            {isOrderCopied ? <CheckIcon /> : <ClipboardIcon />}
            {isOrderCopied ? 'Orden copiado' : 'Copiar orden para WhatsApp'}
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '16px' }}>
          {sortedTeams.map((team, index) => (
            <div
              key={team.id}
              className="flex items-center justify-between"
              style={{ gap: '10px', padding: '6px 10px', border: '1px solid var(--border-subtle)', borderRadius: '4px', fontSize: '13px' }}
            >
              <span style={{ minWidth: 0 }}>
                <span className="mono" style={{ fontWeight: 700, marginRight: '8px' }}>#{index + 1}</span>
                {teamLabel(team, state.members)}
                {team.tastingTime && (
                  <span className="mono" style={{ color: 'var(--text-muted)', marginLeft: '8px' }}>{team.tastingTime} h</span>
                )}
              </span>
              <span className="flex items-center gap-1" style={{ flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '2px 8px' }}
                  onClick={() => handleMoveTurn(index, -1)}
                  disabled={index === 0 || isShuffling}
                  title="Adelantar turno"
                >
                  ▲
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '2px 8px' }}
                  onClick={() => handleMoveTurn(index, 1)}
                  disabled={index === sortedTeams.length - 1 || isShuffling}
                  title="Retrasar turno"
                >
                  ▼
                </button>
              </span>
            </div>
          ))}
        </div>

        <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '2px' }}>Horas de cada turno (opcional)</div>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '10px' }}>
          {hasSchedule
            ? 'Las horas salen junto al turno en la TV, los móviles y el mensaje de WhatsApp.'
            : 'Ahora mismo solo se muestra el orden de salida, sin horas.'}
        </p>

        <div className="flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
          <label style={{ fontSize: '13px', fontWeight: 600 }}>Hora de inicio:</label>
          <input
            type="text"
            className="input mono"
            value={scheduleStart}
            onChange={(e) => setScheduleStart(e.target.value)}
            placeholder="14:00"
            style={{ width: '80px', padding: '6px 8px', fontSize: '13px' }}
          />
          <label style={{ fontSize: '13px', fontWeight: 600, marginLeft: '8px' }}>Minutos por tapa:</label>
          <input
            type="text"
            className="input mono"
            value={scheduleMinutes}
            onChange={(e) => setScheduleMinutes(e.target.value.replace(/\D/g, ''))}
            placeholder="15"
            style={{ width: '64px', padding: '6px 8px', fontSize: '13px' }}
          />
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleGenerateSchedule}>
            {hasSchedule ? 'Recalcular horas' : 'Poner horas'}
          </button>
          {hasSchedule && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClearSchedule}>
              Quitar horas
            </button>
          )}
        </div>

        {isRedrawConfirmOpen && (
          <ConfirmDialog
            title="¿Repetir el sorteo?"
            confirmLabel="Sí, sortear de nuevo"
            cancelLabel="Mantener el orden actual"
            onConfirm={handleDraw}
            onCancel={() => setIsRedrawConfirmOpen(false)}
          >
            <p>
              Los equipos ya conocen su turno y pueden estar preparando su tapa contando con él. Un sorteo nuevo
              cambia todos los turnos a la vez; para un imprevisto concreto es mejor mover solo los equipos afectados.
            </p>
          </ConfirmDialog>
        )}
      </div>

      {/* Privacy Notice Banner */}
      <div className="card" style={{ backgroundColor: 'var(--color-canvas)', borderColor: 'var(--border-color)' }}>
        <div className="flex items-center gap-3">
          <LockIcon style={{ width: '20px', height: '20px', flexShrink: 0 }} />
          <div>
            <strong style={{ fontSize: '14px', color: 'var(--text-primary)' }}>
              Privacidad y Secreto de Tapas Garantizado
            </strong>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Los nombres, fotos e ingredientes de las tapas no aparecen en este panel: solo ves si cada ficha está completa. Cada tapa se descubre en la TV cuando llega su turno.
            </p>
          </div>
        </div>
      </div>

      {/* Fast testing action */}
      <div className="card" style={{ backgroundColor: 'var(--state-info-bg)', borderColor: 'color-mix(in srgb, var(--state-info) 30%, transparent)' }}>
        <div className="flex items-center justify-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ color: 'var(--state-info)', fontSize: '1rem' }}>Simulación inmediata para pruebas</h3>
            <p style={{ fontSize: '13px', color: 'var(--state-info)', marginTop: '2px', opacity: 0.85 }}>
              Rellena votos al azar para todos y salta directo a la gala. Sustituye los votos que hubiera: úsalo solo para ensayar, nunca con el concurso en marcha.
            </p>
          </div>
          <button className="btn btn-primary" onClick={() => setIsSimulateConfirmOpen(true)}>
            Simular Votos y Abrir Gala
          </button>
        </div>
      </div>

      {isSimulateConfirmOpen && (
        <ConfirmDialog
          title="¿Simular votos y abrir la gala?"
          confirmLabel="Sí, simular"
          cancelLabel="Cancelar"
          onConfirm={() => {
            setIsSimulateConfirmOpen(false);
            onSimulateVotes();
          }}
          onCancel={() => setIsSimulateConfirmOpen(false)}
        >
          <p>
            Se sustituyen los votos actuales por votos aleatorios y se salta directamente a la gala. Si
            hay votos reales, se pierden y no se pueden recuperar. Úsalo solo para ensayar.
          </p>
        </ConfirmDialog>
      )}

      {/* Teams Management */}
      <div className="card">
        <div className="flex items-center justify-between" style={{ marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ minWidth: 0 }}>
            <h3>Equipos de este Concurso ({totalTeams} tapas · {totalMembers} personas)</h3>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Hasta 3 personas por tapa. Cada persona entra con su PIN y vota desde su móvil; la ficha del plato es compartida.{' '}
              {voteMode === 'team' ? 'Los votos de cada equipo se funden en uno solo.' : 'Cada voto cuenta por separado.'}{' '}
              {hasVotes
                ? 'Con votos sellados los nombres sí se pueden corregir, pero no cambiar quién cocina.'
                : 'Puedes corregir cada nombre en su campo y añadir o quitar cocineros con «Añadir persona» y la papelera.'}
            </span>
          </div>

          {/* Add team form */}
          <form onSubmit={handleAddTeam} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', flex: '1 1 260px', minWidth: 0 }}>
            <input
              type="text"
              className="input"
              style={{ padding: '6px 12px', fontSize: '13px', width: 'auto', flex: '1 1 180px', minWidth: 0 }}
              placeholder={
                hasVotes
                  ? 'Reinicia la votación para cambiar los equipos'
                  : 'Ana, Luis, Marta (máx. 3, separados por comas)'
              }
              value={newTeamNames}
              onChange={(e) => setNewTeamNames(e.target.value)}
              disabled={hasVotes}
              title={hasVotes ? 'Ya hay votos sellados: los equipos no pueden cambiar' : undefined}
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={hasVotes}
              title={hasVotes ? 'Ya hay votos sellados: los equipos no pueden cambiar' : undefined}
            >
              <PlusIcon />
              Añadir Equipo
            </button>
          </form>
        </div>

        {/* Bulk actions */}
        <div className="flex items-center gap-2" style={{ flexWrap: 'wrap', marginBottom: '14px', paddingBottom: '12px', borderBottom: '1px solid var(--border-subtle)' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyAllLinks}>
            {isAllLinksCopied ? <CheckIcon /> : <ClipboardIcon />}
            {isAllLinksCopied ? 'Accesos copiados' : 'Copiar todos los accesos (con código)'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyReminder}>
            {isReminderCopied ? <CheckIcon /> : <ClockIcon />}
            {isReminderCopied
              ? 'Recordatorio Copiado'
              : `Recordar votación (${pendingMembers.length} pendientes)`}
          </button>
        </div>

        <div className={styles.votersGrid}>
          {sortedTeams.map((team) => {
            const teamMembers = membersOfTeam(team.id, state.members);
            const isComplete = !!team.dishName && !!team.photoUrl && team.ingredients.length > 0;
            const hasDishName = !!team.dishName && team.dishName.trim().length > 0;
            const hasPhoto = !!team.photoUrl && team.photoUrl.trim().length > 0;
            const takenPins = new Set([state.adminPin].concat(
              state.members.filter((m) => !teamMembers.some((tm) => tm.id === m.id)).map((m) => m.pin)
            ));

            return (
              <div key={team.id} className={styles.voterCard} style={{ flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', gap: '6px' }}>
                <div className="flex items-center justify-between" style={{ gap: '8px' }}>
                  <div style={{ fontWeight: 700, fontSize: '14px' }}>
                    Turno #{team.tastingOrder} · {teamLabel(team, state.members)}
                  </div>

                  <div className="flex items-center gap-1">
                    {isComplete ? (
                      <span className="badge badge-green" title="Nombre, ingredientes y fotografía listos">
                        <CheckIcon />
                        Ficha Lista
                      </span>
                    ) : !hasPhoto && photosStatus !== 'ready' ? (
                      <span className="badge badge-neutral" title="Leyendo las fotos de la nube">
                        Cargando foto…
                      </span>
                    ) : !hasPhoto ? (
                      <span className="badge badge-yellow" title="Falta subir la fotografía de la tapa">
                        Falta Foto
                      </span>
                    ) : (
                      <span className="badge badge-neutral" title={hasDishName ? 'Pendiente de completar' : 'Falta el nombre del plato'}>
                        Incompleta
                      </span>
                    )}

                    {state.teams.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: '11px', padding: '3px 8px', color: 'var(--pastel-red-text)' }}
                        onClick={() => {
                          if (window.confirm(`¿Eliminar la tapa del equipo ${teamLabel(team, state.members)}?`)) {
                            onRemoveTeam(state.id, team.id);
                          }
                        }}
                        disabled={hasVotes}
                        title={
                          hasVotes
                            ? 'Ya hay votos sellados: reinicia la votación para cambiar los equipos'
                            : 'Eliminar equipo y sus votos'
                        }
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {teamMembers.map((member) => (
                  <MemberRow
                    key={member.id}
                    member={member}
                    hasVoted={!!state.votes[member.id]}
                    canReopenVote={state.phase === 'VOTACION'}
                    canEditComposition={!hasVotes}
                    canRemove={!hasVotes && teamMembers.length > 1}
                    takenPins={takenPins}
                    copiedMemberId={copiedMemberId}
                    onCopyLink={handleCopyParticipantLink}
                    onSavePin={onUpdateMemberPin}
                    onRegeneratePin={onRegenerateMemberPin}
                    onRemoveVote={handleRemoveVote}
                    onRename={onRenameMember}
                    onRemove={(target) => handleRemoveMember(team.id, target)}
                  />
                ))}

                {addingMemberTo === team.id && (
                  <form
                    onSubmit={(e) => handleAddMember(e, team.id)}
                    style={{
                      display: 'flex',
                      gap: '6px',
                      flexWrap: 'wrap',
                      padding: '8px 0',
                      borderTop: '1px solid var(--border-subtle)'
                    }}
                  >
                    <input
                      type="text"
                      className="input"
                      autoFocus
                      maxLength={40}
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      placeholder="Nombre de la nueva persona"
                      aria-label={`Nombre de la nueva persona en la tapa de ${teamLabel(team, state.members)}`}
                      style={{ flex: '1 1 150px', minWidth: 0, padding: '6px 10px', fontSize: '13px' }}
                    />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={!newMemberName.trim()}>
                      <PlusIcon />
                      Añadir
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={cancelAddMember}>
                      Cancelar
                    </button>
                  </form>
                )}

                {addingMemberTo !== team.id &&
                  (teamMembers.length >= 3 ? (
                    <span className="micro" style={{ color: 'var(--text-subtle)' }}>
                      3 personas · máximo por tapa
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ alignSelf: 'flex-start', color: 'var(--text-muted)' }}
                      onClick={() => openAddMember(team.id)}
                      disabled={hasVotes}
                      title={
                        hasVotes
                          ? 'Ya hay votos sellados: reinicia la votación para cambiar quién cocina.'
                          : 'Añadir una persona a esta tapa'
                      }
                    >
                      <PlusIcon />
                      Añadir persona
                    </button>
                  ))}

                {memberNotice?.teamId === team.id && (
                  <p
                    className="badge badge-red"
                    style={{
                      alignSelf: 'flex-start',
                      textTransform: 'none',
                      letterSpacing: 0,
                      lineHeight: 1.4,
                      whiteSpace: 'normal'
                    }}
                  >
                    {memberNotice.message}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {isCreateModalOpen && (
        <CreateContestModal
          onClose={() => setIsCreateModalOpen(false)}
          onCreate={onCreateContest}
        />
      )}
    </div>
  );
}
