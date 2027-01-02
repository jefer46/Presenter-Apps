import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { clockOf, type AudioPlayer, type AudioRepeat } from "../lib/audioPlayer";
import { open } from "../lib/dialog";
import { t } from "../lib/i18n";
import { AUDIO_EXTENSIONS } from "../lib/media";
import { saveSetting } from "../lib/settings";
import type { Audio as AudioTrack } from "../lib/types";
import { Icon } from "./Icon";

interface Props {
  tracks: AudioTrack[];
  player: AudioPlayer;
  onChanged: () => void;
  onError: (e: unknown) => void;
  droppedFiles?: { paths: string[]; n: number } | null;
}

/** Tab Audio: daftar musik latar dan iringan. */
export function AudioPanel({ tracks, player, onChanged, onError, droppedFiles }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  const importPaths = async (paths: string[]) => {
    for (const [i, path] of paths.entries()) {
      const name = path.split(/[\\/]/).pop() ?? path;
      setBusy(t("Menyalin {i}/{n}: {name}", { i: i + 1, n: paths.length, name }));
      try {
        await api.importAudio(path);
        onChanged();
      } catch (e) {
        onError(`${name}: ${String(e)}`);
      }
    }
    setBusy(null);
  };
  const pick = async () => {
    const picked = await open({ multiple: true, title: t("Pilih file audio"), filters: [{ name: "Audio", extensions: AUDIO_EXTENSIONS }] }).catch(onError);
    if (picked) await importPaths(picked);
  };
  useEffect(() => {
    if (droppedFiles?.paths.length) void importPaths(droppedFiles.paths);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [droppedFiles]);

  const rename = () => {
    if (!renaming) return;
    const { id, name } = renaming;
    setRenaming(null);
    if (name.trim() && name.trim() !== tracks.find((a) => a.id === id)?.name) api.renameAudio(id, name).then(onChanged).catch(onError);
  };

  return (
    <div className="audio-panel">
      <div className="row">
        <button type="button" className="primary" onClick={() => void pick()} disabled={busy !== null}>
          {t("+ Tambah audio")}
        </button>
      </div>
      {busy && <p className="muted">{busy}</p>}
      <p className="muted hint">{t("Musik latar atau iringan: MP3, M4A, WAV, OGG, atau FLAC. Suara keluar dari komputer ini dan tetap berbunyi saat berpindah slide atau tab.")}</p>
      {tracks.length === 0 ? (
        <p className="empty">{t("Belum ada audio. Tambah file, atau seret file audio ke jendela ini.")}</p>
      ) : (
        <ul className="audio-list">
          {tracks.map((a) => {
            const active = player.current?.id === a.id;
            return (
              <li key={a.id} className={active ? "audio-row is-active" : "audio-row"}>
                <button
                  type="button"
                  className="audio-row__play"
                  disabled={a.missing}
                  onClick={() => (active ? player.toggle() : player.play(a))}
                  aria-label={active && player.playing ? t("Jeda") : t("Putar “{name}”", { name: a.name })}
                  title={active && player.playing ? t("Jeda") : t("Putar “{name}”", { name: a.name })}
                >
                  <Icon name={active && player.playing ? "pause" : "play"} size={15} />
                </button>
                {renaming?.id === a.id ? (
                  <input
                    autoFocus
                    value={renaming.name}
                    maxLength={160}
                    aria-label={t("Nama")}
                    onChange={(e) => setRenaming({ id: a.id, name: e.target.value })}
                    onBlur={rename}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") rename();
                      if (e.key === "Escape") setRenaming(null);
                    }}
                  />
                ) : (
                  <span className="audio-row__name" title={a.name}>
                    {a.name}
                    {a.missing && <small className="warn">{t("file hilang")}</small>}
                  </span>
                )}
                {confirmId === a.id ? (
                  <button
                    type="button"
                    className="danger"
                    autoFocus
                    onBlur={() => setConfirmId(null)}
                    onClick={() => {
                      setConfirmId(null);
                      if (active) player.stop();
                      api.deleteAudio(a.id).then(onChanged).catch(onError);
                    }}
                  >
                    {t("Hapus?")}
                  </button>
                ) : (
                  <span className="audio-row__tools">
                    <button type="button" onClick={() => setRenaming({ id: a.id, name: a.name })} title={t("Ganti nama")} aria-label={t("Ganti nama")}>
                      <Icon name="edit" size={13} />
                    </button>
                    <button type="button" onClick={() => setConfirmId(a.id)} title={t("Hapus")} aria-label={t("Hapus")}>
                      <Icon name="trash" size={13} />
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const REPEAT_NEXT: Record<AudioRepeat, AudioRepeat> = { off: "all", all: "one", one: "off" };

/** Pemutar kecil di bawah layar operator; tampil selama ada audio yang dipilih. */
export function AudioBar({ player, repeat, onError }: { player: AudioPlayer; repeat: AudioRepeat; onError: (e: unknown) => void }) {
  if (!player.current) return null;
  const repeatLabel = { off: t("Ulangi: mati"), all: t("Ulangi: semua audio"), one: t("Ulangi: audio ini") }[repeat];
  // Lepas fokus setelah digeser, supaya tombol panah kembali mengganti slide.
  const release = (e: React.SyntheticEvent<HTMLInputElement>) => e.currentTarget.blur();
  return (
    <div className="audio-bar" role="group" aria-label={t("Pemutar audio")}>
      <button type="button" onClick={() => player.skip(-1)} title={t("Audio sebelumnya")} aria-label={t("Audio sebelumnya")}>
        <Icon name="prevTrack" size={15} />
      </button>
      <button type="button" className="audio-bar__play" onClick={player.toggle} title={player.playing ? t("Jeda") : t("Putar")} aria-label={player.playing ? t("Jeda") : t("Putar")}>
        <Icon name={player.playing ? "pause" : "play"} size={17} />
      </button>
      <button type="button" onClick={() => player.skip(1)} title={t("Audio berikutnya")} aria-label={t("Audio berikutnya")}>
        <Icon name="nextTrack" size={15} />
      </button>
      <span className="audio-bar__name" title={player.current.name}>
        {player.current.name}
      </span>
      <span className="audio-bar__time">{clockOf(player.time)}</span>
      <input
        type="range"
        className="audio-bar__seek"
        min={0}
        max={player.duration || 1}
        step={0.5}
        value={Math.min(player.time, player.duration || 1)}
        disabled={!player.duration}
        aria-label={t("Posisi audio")}
        onChange={(e) => player.seek(Number(e.target.value))}
        onPointerUp={release}
      />
      <span className="audio-bar__time">{clockOf(player.duration)}</span>
      <button type="button" className={player.fading ? "is-active" : undefined} disabled={!player.playing} onClick={player.fadeOut} title={t("Kecilkan pelan-pelan lalu jeda")}>
        {t("Pudar")}
      </button>
      <button
        type="button"
        className={repeat === "off" ? undefined : "is-active"}
        onClick={() => void saveSetting("audioRepeat", REPEAT_NEXT[repeat]).catch(onError)}
        title={repeatLabel}
        aria-label={repeatLabel}
      >
        <Icon name="repeat" size={15} />
        {repeat === "one" && <small>1</small>}
      </button>
      <Icon name="volume" size={15} />
      <input
        type="range"
        className="audio-bar__volume"
        min={0}
        max={1}
        step={0.01}
        value={player.volume}
        aria-label={t("Volume audio")}
        title={`${Math.round(player.volume * 100)}%`}
        onChange={(e) => player.setVolume(Number(e.target.value))}
        onPointerUp={release}
      />
      <button type="button" onClick={player.stop} title={t("Tutup pemutar")} aria-label={t("Tutup pemutar")}>
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}
