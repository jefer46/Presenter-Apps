import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { bridgeWindowLabel, inTauri } from "./lib/bridge";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { OperatorApp } from "./windows/OperatorApp";
import { OutputApp } from "./windows/OutputApp";
import { ObsApp } from "./windows/ObsApp";
import { StageApp } from "./windows/StageApp";
import "./fonts.css";
import "./styles.css";
import "./themes.css";
import "./themes-extra.css";
import "./themes-modern.css";
import "./themes-galeri.css";
import "./themes-sinema.css";
import "./warta.css";
import "./fitur.css";

// Satu bundle untuk semua jendela; label jendela menentukan tampilannya.
// Di layar HDMI tablet (tanpa Tauri) labelnya dari alamat: ?window=output.
const label = inTauri ? getCurrentWebviewWindow().label : bridgeWindowLabel();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {label === "output" ? (
      <OutputApp />
    ) : label === "stage" ? (
      <StageApp />
    ) : label === "obs" ? (
      <ObsApp />
    ) : (
      <ErrorBoundary>
        <OperatorApp />
      </ErrorBoundary>
    )}
  </StrictMode>,
);
