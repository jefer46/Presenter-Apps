import { useState } from "react";
import { Modal } from "./Modal";

interface Props {
  current: string | null;
  onShow: (message: string) => void;
  onClear: () => void;
  onClose: () => void;
}

const TEMPLATES = [
  "Mohon ponsel dinonaktifkan atau dalam mode senyap selama ibadah",
  "Orang tua dari anak … diharap menjemput anaknya di ruang Sekolah Minggu",
  "Pemilik kendaraan dengan nomor polisi … mohon memindahkan kendaraannya",
  "Ibadah akan segera dimulai, jemaat dimohon mengambil tempat",
];

/** Pesan berjalan di bagian bawah proyektor tanpa mengganti slide. */
export function MessageDialog({ current, onShow, onClear, onClose }: Props) {
  const [text, setText] = useState(current ?? "");
  return (
    <Modal
      title="Pesan di layar"
      onClose={onClose}
      footer={
        <>
          {current && (
            <button type="button" className="danger" onClick={onClear}>
              Hapus pesan dari layar
            </button>
          )}
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            Batal
          </button>
          <button type="button" className="primary" disabled={!text.trim()} onClick={() => onShow(text.trim())}>
            Tampilkan
          </button>
        </>
      }
    >
      <label className="field">
        Pesan (tampil di bawah slide; pesan panjang berjalan)
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} autoFocus />
      </label>
      <div className="field">
        Contoh
        <div className="template-list">
          {TEMPLATES.map((t) => (
            <button key={t} type="button" className="link" onClick={() => setText(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
