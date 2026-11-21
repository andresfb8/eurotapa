import { Fragment, useEffect, useState } from 'react';
import { Member, Team, VoteMode } from '../../types/contest';
import { teamLabel } from '../../utils/teams';
import { FullscreenButton } from '../tv/TVShell';
import tv from '../tv/TVStage.module.css';
import styles from './VotingTVView.module.css';

interface VotingTVViewProps {
  teams: Team[];
  members: Member[];
  votedCount: number;
  totalVoters: number;
  /** Individual or combined voting: it only changes the caption, the counter is always ballots. */
  voteMode?: VoteMode;
  /** False on the public TV screen: only the organizer can start the gala. */
  canControl: boolean;
  onStartGala: () => void;
}

const SLIDE_SECONDS = 10;
/** Ingredients shown before the "+n" counter: more chips would eat the dish name. */
const MAX_CHIPS = 4;

const pad2 = (value: number) => String(value).padStart(2, '0');

/**
 * TV screen while the jury votes on their phones.
 *
 * Composition: the served tapa takes the left half as a plate with its own credit line; the right
 * half is the scoreboard of the vote itself (ballots sealed, one segment per jury, the dish card and
 * the filmstrip of every tapa). Everything is measured in stage units, so it holds at 1920x1080 and
 * at 2560x1440 alike.
 */
export function VotingTVView({
  teams,
  members,
  votedCount,
  totalVoters,
  voteMode = 'individual',
  canControl,
  onStartGala
}: VotingTVViewProps) {
  const sorted = [...teams].sort((a, b) => a.tastingOrder - b.tastingOrder);
  const [slideIndex, setSlideIndex] = useState(0);

  useEffect(() => {
    if (sorted.length <= 1) return;
    const interval = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % sorted.length);
    }, SLIDE_SECONDS * 1000);
    return () => clearInterval(interval);
  }, [sorted.length]);

  const currentIndex = sorted.length > 0 ? slideIndex % sorted.length : 0;
  const currentTeam = sorted[currentIndex];
  const sealed = Math.min(votedCount, totalVoters);
  const allVoted = totalVoters > 0 && sealed >= totalVoters;
  const maxPoints = Math.max(teams.length - 1, 0);
  const dishName = currentTeam
    ? currentTeam.dishName?.trim() || `Tapa de ${teamLabel(currentTeam, members)}`
    : '';
  const ingredients = currentTeam?.ingredients ?? [];
  const hiddenIngredients = Math.max(0, ingredients.length - MAX_CHIPS);
  const hasVotes = sealed > 0;
  // Reparto que cada jurado tiene delante: de maxPoints a 1. Con muchas tapas se resume.
  const scaleValues = maxPoints <= 10 ? Array.from({ length: maxPoints }, (_, i) => maxPoints - i) : null;

  if (sorted.length === 0) {
    return (
      <div className={tv.screen}>
        <div className={styles.empty}>
          <span className={styles.emptyMark}>Sin tapas</span>
          <h1 className={styles.emptyTitle}>Todavía no hay nada que votar</h1>
          <p className={styles.emptyLead}>
            Añade las tapas y los participantes desde el mando del organizador y vuelve a esta
            pantalla.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={tv.screen}>
      <div className={styles.layout}>
        {/* The served tapa, full height */}
        <figure className={styles.plate}>
          {currentTeam?.photoUrl ? (
            <Fragment key={currentTeam.id}>
              {/* La foto entera, sin recortes; el hueco lo rellena ella misma desenfocada */}
              <img src={currentTeam.photoUrl} alt="" className={styles.plateBackdrop} aria-hidden="true" />
              <img src={currentTeam.photoUrl} alt="" className={styles.plateImg} />
            </Fragment>
          ) : (
            <div className={styles.plateEmpty}>
              <span className={styles.plateEmptyText}>Sin fotografía</span>
            </div>
          )}

          <figcaption className={styles.credit}>
            <span className={styles.creditOrder}>
              Tapa <b>{pad2(currentTeam?.tastingOrder ?? currentIndex + 1)}</b>
            </span>
            {currentTeam && (
              <span className={styles.creditTeam}>{teamLabel(currentTeam, members)}</span>
            )}
          </figcaption>
        </figure>

        {/* The vote itself */}
        <section className={styles.data}>
          <div className={styles.topline}>
            <span className={`${styles.status} ${allVoted ? styles.statusClosed : styles.statusOpen}`}>
              {allVoted ? 'Votación cerrada' : 'Votación abierta'}
            </span>
            <span className={styles.topMeta}>
              Tapa {pad2(currentIndex + 1)} / {pad2(sorted.length)}
            </span>
          </div>

          <div className={styles.countBlock}>
            <span className={styles.captionLabel}>Papeletas selladas</span>
            <div className={styles.count}>
              <span className={styles.countNow}>{sealed}</span>
              <span className={styles.countTotal}>/{totalVoters}</span>
            </div>
            <div className={styles.countFoot}>
              <span className={styles.modeTag}>
                {voteMode === 'team' ? 'Voto combinado por tapa' : 'Una papeleta por persona'}
              </span>
              {maxPoints > 0 && (
                <span className={styles.scale} aria-label={`Reparto de ${maxPoints} a 1`}>
                  <span className={styles.scaleLabel}>Reparto</span>
                  {scaleValues ? (
                    scaleValues.map((value, index) => (
                      <span
                        key={value}
                        className={index === 0 ? styles.scaleTop : styles.scaleItem}
                      >
                        {value}
                      </span>
                    ))
                  ) : (
                    <>
                      <span className={styles.scaleTop}>{maxPoints}</span>
                      <span className={styles.scaleGap}>…</span>
                      <span className={styles.scaleItem}>1</span>
                    </>
                  )}
                </span>
              )}
            </div>
            {(allVoted || !hasVotes) && (
              <span className={styles.captionValue}>
                {allVoted
                  ? 'Están todas. La gala puede empezar.'
                  : 'Esperando la primera papeleta.'}
              </span>
            )}
          </div>

          <div
            className={styles.meter}
            role="progressbar"
            aria-label="Papeletas selladas"
            aria-valuemin={0}
            aria-valuemax={totalVoters}
            aria-valuenow={sealed}
          >
            {totalVoters > 0 ? (
              Array.from({ length: totalVoters }).map((_, index) => (
                <span
                  key={index}
                  className={`${styles.segment} ${
                    allVoted
                      ? styles.segmentAll
                      : index < sealed
                      ? styles.segmentDone
                      : ''
                  }`}
                />
              ))
            ) : (
              <span className={styles.segment} />
            )}
          </div>

          <div key={currentTeam?.id} className={styles.dishBlock}>
            <h1 className={styles.dish}>{dishName}</h1>
            {currentTeam?.description && (
              <p className={styles.description}>{currentTeam.description}</p>
            )}
            {ingredients.length > 0 && (
              <div className={styles.chips}>
                {ingredients.slice(0, MAX_CHIPS).map((ingredient, index) => (
                  <span key={`${ingredient}-${index}`} className={styles.chip}>
                    {ingredient}
                  </span>
                ))}
                {hiddenIngredients > 0 && (
                  <span className={`${styles.chip} ${styles.chipMore}`}>
                    +{hiddenIngredients}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className={styles.strip}>
            <div className={styles.stripHead}>
              <span className={styles.stripLabel}>En pantalla</span>
              <span className={styles.stripCount}>
                {SLIDE_SECONDS} s por tapa
              </span>
            </div>
            <div className={styles.thumbs} aria-hidden="true">
              {sorted.map((team, index) => (
                <span
                  key={team.id}
                  className={`${styles.thumb} ${index === currentIndex ? styles.thumbActive : ''}`}
                >
                  {team.photoUrl ? (
                    <img src={team.photoUrl} alt="" />
                  ) : (
                    <span className={styles.thumbEmpty} />
                  )}
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>

      {canControl && (
        <div className={tv.controlBar}>
          <div className={tv.controlGroup}>
            <FullscreenButton />
            <span className={tv.controlHint}>
              Al empezar la gala se cierra la votación: quien no haya sellado su voto se queda fuera.
            </span>
          </div>
          <button className="btn btn-primary" onClick={onStartGala} disabled={!hasVotes}>
            {hasVotes ? 'Comenzar la Gran Gala' : 'Esperando votos'}
            <svg className="icon" viewBox="0 0 24 24">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
