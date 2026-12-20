; Langkah tambahan installer NSIS (dipanggil oleh Tauri).

!macro NSIS_HOOK_POSTINSTALL
  ; Windows menyimpan ikon aplikasi di cache. Saat memperbarui di lokasi yang
  ; sama, pintasan desktop bisa tetap menampilkan ikon lama: minta Explorer
  ; memuat ulang ikon (SHCNE_ASSOCCHANGED + SHCNF_FLUSH), lalu segarkan cache.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x1000, p 0, p 0)'
  nsExec::Exec '"$SYSDIR\ie4uinit.exe" -show'
!macroend
