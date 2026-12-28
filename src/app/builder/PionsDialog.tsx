import { pionsCost, type PionsSummary } from "@core";
import { Button, Dialog } from "@ui";
import { PionIcon } from "./icons";

/**
 * Bouton du bandeau de liste qui affiche le total de P.I.O.N. et ouvre leur modale. Le libellé
 * « P.I.O.N. » disparaît sur téléphone, où ne restent que l'icône et le nombre.
 */
export function PionsChip({ pions, onOpen }: { pions: PionsSummary; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="bld-pions"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-label={`P.I.O.N. : ${pions.total}, choisir le nombre à acheter`}
    >
      <PionIcon className="bld-pions-ico" />
      <span className="bld-pions-n">{pions.total}</span>
      <span className="bld-pions-txt">P.I.O.N.</span>
    </button>
  );
}

/** Modale des P.I.O.N. : choix du nombre acheté et rappel de ceux qu'offrent les figurines. */
export function PionsDialog({
  pions,
  onPick,
  onClose,
}: {
  pions: PionsSummary;
  onPick: (count: number) => void;
  onClose: () => void;
}) {
  const choices = Array.from({ length: pions.prices.length + 1 }, (_, n) => n);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="P.I.O.N."
      size="sm"
      footer={
        <>
          <span className="bld-pdlg-total">
            Total : <strong>{pions.total} P.I.O.N.</strong>
          </span>
          <Button variant="primary" onClick={onClose}>
            Fermer
          </Button>
        </>
      }
    >
      <p className="bld-pdlg-intro">
        Passage d'Initiative Obtenu par le Nombre : chaque P.I.O.N. remplace une de vos activations et rend
        la main à l'adversaire.
      </p>

      <section className="bld-pdlg-sec">
        <div className="bld-pdlg-head">
          <span>Achetés</span>
          <span className="bld-pdlg-cost">{pions.cost} Ko</span>
        </div>
        <div
          role="radiogroup"
          aria-label="Nombre de P.I.O.N. achetés"
          className="bld-pdlg-choices"
          style={{ gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))` }}
        >
          {choices.map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={n === pions.bought}
              className="bld-pdlg-choice"
              onClick={() => onPick(n)}
            >
              <span className="n">{n === 0 ? "Aucun" : n}</span>
              <span className="ko">{pionsCost(pions.prices, n)} Ko</span>
            </button>
          ))}
        </div>
        <p className="bld-pdlg-note">
          À acheter une fois les Fers de Lance révélés, si le vôtre a moins de Safars et moins de niveaux que
          celui d'en face. Jamais plus que le nombre d'activations adverses.
        </p>
      </section>

      <section className="bld-pdlg-sec">
        <div className="bld-pdlg-head">
          <span>Offerts</span>
          <span className="bld-pdlg-free">gratuits</span>
        </div>
        {pions.free.length === 0 ? (
          <p className="bld-pdlg-note">Aucune figurine de la liste n'en apporte.</p>
        ) : (
          pions.free.map((f) => (
            <div key={f.label} className="bld-pdlg-src">
              <PionIcon className="ico" />
              <span className="who">
                <span className="nm">{f.label}</span>
                <span className="txt">{f.text}</span>
              </span>
              <span className="amt">+{f.amount}</span>
            </div>
          ))
        )}
      </section>
    </Dialog>
  );
}
