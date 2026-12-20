import { useState } from "react";
import { formatRemaining, untilClock } from "../lib/time";
import { Modal } from "./Modal";
import { locale, t } from "../lib/i18n";

interface Props {
  running: boolean;
  onStart: (until: number, title: string) => void;
  onStop: () => void;
  onClose: () => void;
}

const QUICK = [1, 3, 5, 10, 15, 30];

export function CountdownDialog({ running, onStart, onStop, onClose }: Props) {
  const [title, setTitle] = useState(() => t("Ibadah akan dimulai dalam"));
  const [minutes, setMinutes] = useState(5);
  const [clock, setClock] = useState("");

  const target = clock ? untilClock(clock) : Date.now() + minutes * 60_000;

  return (
    <Modal
      title={t("Hitung mundur")}
      onClose={onClose}
      footer={
        <>
          {running && (
            <button type="button" className="danger" onClick={onStop}>
              {t("Hentikan hitung mundur")}
            </button>
          )}
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t("Batal")}
          </button>
          <button
            type="button"
            className="primary"
            disabled={target === null}
            onClick={() => target !== null && onStart(target, title.trim())}
          >
            {t("Tampilkan di proyektor")}
          </button>
        </>
      }
    >
      <label className="field">
        {t("Teks di atas waktu")}
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="field">
        {t("Lama")}
        <div className="row">
          {QUICK.map((n) => (
            <button
              key={n}
              type="button"
              className={!clock && minutes === n ? "primary" : ""}
              onClick={() => {
                setClock("");
                setMinutes(n);
              }}
            >
              {t("{n} menit", { n })}
            </button>
          ))}
        </div>
      </div>
      <label className="field">
        {t("atau sampai jam (mis. 09:00)")}
        <input type="time" value={clock} onChange={(e) => setClock(e.target.value)} />
      </label>
      {target !== null && (
        <p className="muted">
          {t(
            "Berakhir pukul {time} ({left}). Hitung mundur juga tampil di layar panggung. Klik slide mana pun untuk kembali ke slide.",
            {
              time: new Date(target).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }),
              left: formatRemaining(target - Date.now()),
            },
          )}
        </p>
      )}
    </Modal>
  );
}
