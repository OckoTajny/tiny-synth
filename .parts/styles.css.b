  border-color: color-mix(in srgb, var(--c) 72%, #fbf3ec);
  background: var(--c);
  box-shadow:
    inset 0 -3px 0 rgba(0, 0, 0, 0.22),
    0 0 13px color-mix(in srgb, var(--c) 26%, transparent);
}

.pad.is-on::before {
  background: rgba(20, 10, 11, 0.42);
}

.pad.is-on:hover {
  background: color-mix(in srgb, var(--c) 86%, #fbf3ec);
}

.pad.is-on.is-playhead {
  box-shadow:
    inset 0 -3px 0 rgba(0, 0, 0, 0.18),
    0 0 18px color-mix(in srgb, var(--c) 55%, transparent);
}

/* Melodická mřížka */
.track-row.is-melody {
  padding-top: var(--row-pad);
  padding-bottom: var(--row-pad);
}

.note-labels {
  display: grid;
  grid-template-rows: repeat(8, var(--note-h));
  gap: 2px;
  align-items: center;
  align-self: center;
  min-width: 0;
  padding-right: 1px;
}

/* Prázdný sloupec s názvy not u bubnů musí zůstat v gridu (drží 2. sloupec),
   ale nesmí držet výšku řádku. */
.note-labels:empty {
  height: 0;
  overflow: hidden;
  visibility: hidden;
}

.note-label {
  color: var(--dim);
  font-size: 8px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.02em;
  text-align: right;
  white-space: nowrap;
}

.note-label.is-root {
  color: var(--muted);
}

.melody-beat {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-rows: repeat(8, var(--note-h));
  grid-auto-flow: column;
  gap: 2px var(--cell-gap);
  min-width: 0;
}

.note {
  display: flex;
  align-items: center;
  justify-content: center;
  height: var(--note-h);
  overflow: hidden;
  border-color: #2a1d1f;
  background: #171011;
}

.note::before {
  top: 2px;
  left: 2px;
  width: 3px;
  height: 3px;
  background: transparent;
}

.note.is-root:not(.is-on) {
  border-color: #332426;
  background: #1b1213;
}

.note .note-name {
  display: none;
  color: #1a0c0d;
  font-family: var(--font-pixel);
  font-size: 7px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.02em;
  white-space: nowrap;
  pointer-events: none;
}

.note:hover {
  border-color: color-mix(in srgb, var(--c) 60%, #2a1d1f);
  background: color-mix(in srgb, var(--c) 20%, #191011);
}

.note:hover .note-name {
  display: block;
  color: color-mix(in srgb, var(--c) 78%, #fbf3ec);
}

.note.is-on,
.note.is-on:hover {
  border-color: color-mix(in srgb, var(--c) 72%, #fbf3ec);
  background: var(--c);
  box-shadow:
    inset 0 -2px 0 rgba(0, 0, 0, 0.22),
    0 0 10px color-mix(in srgb, var(--c) 25%, transparent);
}

.note.is-on::before {
  background: rgba(20, 10, 11, 0.35);
}

.note.is-on .note-name,
.note.is-on:hover .note-name {
  display: block;
  color: #1a0c0d;
}

.note.is-on.is-playhead {
  box-shadow:
    inset 0 -2px 0 rgba(0, 0, 0, 0.18),
    0 0 15px color-mix(in srgb, var(--c) 55%, transparent);
}

.section-rule {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 4px 2px 3px;
  color: #c7a45c;
  font-family: var(--font-pixel);
  font-size: 7.5px;
  line-height: 1.2;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.section-rule::before,
.section-rule::after {
  content: '';
  flex: 1 1 auto;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--line-strong));
}

.section-rule::after {
  background: linear-gradient(90deg, var(--line-strong), transparent);
}

.seq-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 7px;
  padding-top: 7px;
  border-top: 1px solid rgba(251, 243, 236, 0.06);
  color: var(--dim);
  font-size: 9px;
  line-height: 1.5;
}

.seq-hint {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 3px;
}

.seq-hint-right {
  flex: 0 0 auto;
  white-space: nowrap;
}

.foot-plus {
  display: inline-grid;
  place-items: center;
  width: 13px;
  height: 13px;
  margin-right: 3px;
  padding-top: 1px;
  background: var(--red);
  color: #1a0a0b;
  font-family: var(--font-pixel);
  font-size: 8px;
  line-height: 1;
}

/* --------------------------------------------------------------------------
   Patička
   -------------------------------------------------------------------------- */

.footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 5px 16px;
  padding: 0 2px 2px;
  color: var(--dim);
  font-size: 9px;
  line-height: 1.5;
  letter-spacing: 0.02em;
}

.footer p {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px;
  margin: 0;
}

.footer-credit {
  color: var(--muted);
  font-weight: 500;
}

.footer-pixel {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-right: 5px;
  background: var(--red);
  box-shadow: 5px -5px 0 rgba(255, 90, 94, 0.35);
}

.footer-keys .kbd {
  margin-right: 2px;
}

/* --------------------------------------------------------------------------
   Dialog – lokální banka
   -------------------------------------------------------------------------- */

.dialog {
  width: min(620px, calc(100vw - 24px));
  max-width: none;
  max-height: min(720px, calc(100dvh - 28px));
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--line-strong);
  border-top: 2px solid var(--red);
  border-radius: 0;
  background: linear-gradient(180deg, #1b1213, #130c0d);
  color: var(--text);
  box-shadow: 6px 6px 0 rgba(0, 0, 0, 0.55);
}

.dialog::backdrop {
  background: rgba(7, 3, 4, 0.8);
  backdrop-filter: blur(2px);
}

.dialog-inner {
  display: flex;
  flex-direction: column;
  gap: 13px;
  max-height: inherit;
  padding: 18px 18px 16px;
  overflow-y: auto;
}

.dialog-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.dialog-head h2 {
  margin: 5px 0 0;
  font-family: var(--font-pixel);
  font-size: 15px;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: 0.01em;
}

.dialog-close {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--line-strong);
  border-radius: 1px;
  background: #120c0d;
  color: var(--muted);
  font-size: 14px;
  line-height: 1;
  box-shadow: 2px 2px 0 #000;
  transition:
    border-color 0.12s ease,
    color 0.12s ease,
    transform 0.08s ease;
}

.dialog-close:hover {
  border-color: var(--red);
  color: var(--text);
}

.dialog-close:active {
  transform: translate(1px, 1px);
}

.dialog-note {
  margin: 0;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.6;
}

.bank-status {
  min-height: 0;
  margin: -4px 0 0;
  color: var(--mint);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.5;
}

.bank-status:empty {
  display: none;
}

.bank-status.is-error {
  color: var(--amber);
}

.save-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 11px 12px 12px;
  background: #110b0c;
  border: 1px solid var(--line);
}

.field-label {
  color: var(--muted);
  font-family: var(--font-pixel);
  font-size: 8px;
  line-height: 1.2;
  letter-spacing: 0.03em;
}

.save-row {
  display: flex;
  gap: 8px;
}

.text-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 38px;
  padding: 0 10px;
  border: 1px solid var(--line-strong);
  border-radius: 1px;
  outline: none;
  background: #0c0708;
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 12px;
  box-shadow: inset 2px 2px 0 rgba(0, 0, 0, 0.35);
}

.text-input::placeholder {
  color: var(--dim);
}

.text-input:focus {
  border-color: var(--red);
}

.save-row .btn {
  flex: 0 0 auto;
  height: 38px;
}

.bank-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 7px;
}

.bank-section-head h3 {
  margin: 0;
  color: var(--text);
  font-family: var(--font-pixel);
  font-size: 10px;
  font-weight: 400;
  line-height: 1.3;
  letter-spacing: 0.02em;
}

.bank-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 300px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.bank-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 10px;
  border: 1px solid var(--line);
  background: #130d0e;
  transition:
    background 0.12s ease,
    border-color 0.12s ease;
}

.bank-item:hover {
  border-color: var(--line-strong);
  background: #1a1112;
}

.bank-item-main {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.bank-item-name {
  font-size: 12px;
  font-weight: 700;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.bank-item-meta {
  color: var(--dim);
  font-size: 9.5px;
  line-height: 1.4;
}

.bank-item-actions {
  flex: 0 0 auto;
  display: flex;
  gap: 5px;
}

.btn-small {
  min-height: 30px;
  padding: 6px 9px;
  font-size: 10px;
  box-shadow: 2px 2px 0 #050304;
}

.btn-danger:hover {
  border-color: var(--red);
  color: var(--red);
}

.bank-empty {
  margin: 0;
  padding: 16px 12px;
  border: 1px dashed var(--line-strong);
  color: var(--dim);
  font-size: 11px;
  line-height: 1.5;
  text-align: center;
}

.bank-empty[hidden] {
  display: none;
}

/* --------------------------------------------------------------------------
   Knihovna herních předvoleb
   -------------------------------------------------------------------------- */

.dialog-library {
  width: min(800px, calc(100vw - 24px));
  max-height: min(800px, calc(100dvh - 28px));
}

.dialog-library .dialog-inner {
  gap: 10px;
}

.lib-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.lib-search-row {
  display: flex;
  gap: 8px;
}

.lib-search-row .text-input {
  flex: 1 1 auto;
  height: 36px;
}

.lib-search-row .btn {
  flex: 0 0 auto;
  height: 36px;
  min-height: 36px;
}

.lib-genres {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}

.lib-chip {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  padding: 5px 7px 4px;
  border: 1px solid var(--line);
  border-radius: 1px;
  background: #120c0d;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  transition:
    border-color 0.12s ease,
    background 0.12s ease,
    color 0.12s ease;
}

.lib-chip:hover {
  border-color: var(--line-strong);
  color: var(--text);
}

.lib-chip.is-active {
  border-color: var(--g, var(--text));
  background: var(--g, var(--text));
  color: #160c0d;
  font-weight: 800;
}

.lib-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 30px;
}

.lib-now {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--text);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lib-bar .btn-small {
  flex: 0 0 auto;
}

.lib-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-content: start;
  gap: 5px;
  max-height: min(48dvh, 430px);
  margin: 0;
  padding: 2px 4px 2px 0;
  overflow-y: auto;
  list-style: none;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) transparent;
}

.lib-list[hidden] {
  display: none;
}

.lib-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 44px;
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-left: 3px solid var(--g, var(--line-strong));
  border-radius: 1px;
  background: #130d0e;
  color: var(--text);
  font: inherit;
  text-align: left;
  transition:
    background 0.12s ease,
    border-color 0.12s ease,
    transform 0.08s ease;
}

.lib-item:hover {
  border-color: var(--line-strong);
  border-left-color: var(--g, var(--muted));
  background: #1d1314;
}

.lib-item:active {
  transform: translateY(1px);
}

.lib-item.is-active {
  border-color: var(--text);
  border-left-color: var(--red);
  background: var(--text);
  color: #160c0d;
  box-shadow: 2px 2px 0 var(--red-deep);
}

.lib-num {
  color: var(--dim);
  font-family: var(--font-pixel);
  font-size: 7.5px;
  line-height: 1;
  letter-spacing: 0.02em;
}

.lib-item.is-active .lib-num {
  color: var(--red-deep);
}

.lib-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.lib-name {
  overflow: hidden;
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lib-tag {
  overflow: hidden;
  color: var(--muted);
  font-size: 9px;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lib-item.is-active .lib-tag {
  color: #6b4a48;
}

.lib-side {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}

.lib-genre {
  padding: 2px 4px 3px;
  border: 1px solid var(--g, var(--line-strong));
  color: var(--g, var(--muted));
  font-family: var(--font-pixel);
  font-size: 6.5px;
  line-height: 1.2;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.lib-item.is-active .lib-genre {
  border-color: #160c0d;
  background: #160c0d;
  color: var(--g, var(--muted));
}

.lib-meta {
  color: var(--dim);
  font-size: 8.5px;
  line-height: 1.2;
  white-space: nowrap;
}

.lib-item.is-active .lib-meta {
  color: #6b4a48;
}

/* --------------------------------------------------------------------------
   Toast
   -------------------------------------------------------------------------- */

.toast {
  position: fixed;
  left: 50%;
  bottom: 20px;
  z-index: 100;
  max-width: min(92vw, 560px);
  padding: 10px 14px;
  border: 1px solid var(--line-strong);
  border-left: 3px solid var(--red);
  background: #1e1314;
  color: var(--text);
  font-size: 11px;
  line-height: 1.5;
  text-align: center;
  box-shadow: 4px 4px 0 rgba(0, 0, 0, 0.5);
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, 14px);
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}

.toast.is-visible {
  opacity: 1;
  transform: translate(-50%, 0);
}

.toast.is-ok {
  border-left-color: var(--mint);
}

.toast.is-error {
  border-left-color: var(--amber);
}

/* --------------------------------------------------------------------------
   Animace
   -------------------------------------------------------------------------- */

@keyframes blink {
  0%,
  49% {
    opacity: 1;
  }
  50%,
  100% {
    opacity: 0.35;
  }
}

@keyframes eq-bounce {
  0% {
    transform: scaleY(0.3);
  }
  50% {
    transform: scaleY(1);
  }
  100% {
    transform: scaleY(0.55);
  }
}

/* --------------------------------------------------------------------------
   Responzivita
   -------------------------------------------------------------------------- */

@media (max-width: 1000px) {
  .transport {
    grid-template-columns: 1fr 1fr;
  }

  .scope-card {
    grid-column: 1 / -1;
    min-height: 74px;
  }

  .scope-card .scope {
    max-height: 48px;
  }
}

@media (max-width: 1020px) {
  .preset-rail {
    flex-wrap: wrap;
    row-gap: 6px;
  }

  .preset-tabs {
    flex: 1 1 0;
  }

  .rail-now {
    order: 4;
    flex: 1 1 100%;
    max-width: none;
    padding: 5px 0 0 2px;
    border-left: 0;
    border-top: 1px solid var(--line);
  }
}

@media (max-width: 880px) {
  .topbar {
    flex-wrap: wrap;
    gap: 10px;
  }

  .top-actions {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    width: 100%;
    gap: 6px;
  }

  .toolbar-sep {
    display: none;
  }

  .top-actions .btn {
    width: 100%;
    padding: 9px 4px;
    gap: 5px;
    font-size: 10px;
  }

  .btn-icon {
    width: 12px;
    height: 12px;
  }

  #btnWav .btn-label {
    min-width: 0;
  }
}

@media (max-width: 760px) {
  :root {
    --label-w: 86px;
    --notes-w: 22px;
    --pad-h: 34px;
    --note-h: 18px;
    --beat-gap: 5px;
    --cell-gap: 2px;
    --track-gap: 4px;
    --row-pad: 2px;
    --row-gap-x: 5px;
  }

  .app {
    width: calc(100% - 20px);
    padding: 11px 0 20px;
    gap: 9px;
  }

  .brand {
    gap: 10px;
  }

  .brand-mark {
    width: 38px;
    height: 38px;
    padding: 6px;
  }

  .brand-title {
    font-size: 21px;
  }

  .brand-sub {
    font-size: 8px;
    letter-spacing: 0.1em;
  }

  .top-actions {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .top-actions .btn {
    min-height: 34px;
    padding: 8px 5px;
    font-size: 10px;
    gap: 5px;
  }

  .preset-rail {
    gap: 6px;
    padding: 6px 6px;
  }

  .rail-label {
    display: none;
  }

  .preset-tab {
    padding: 6px 8px 5px;
    font-size: 10px;
    gap: 6px;
  }

  .library-btn {
    padding: 6px 7px 5px;
    font-size: 10px;
    gap: 5px;
  }

  .dialog-library {
    width: calc(100vw - 16px);
    max-height: calc(100dvh - 20px);
  }

  .dialog-library .dialog-inner {
    padding: 13px 11px 11px;
    gap: 8px;
  }

  .lib-genres {
    flex-wrap: nowrap;
    padding-bottom: 4px;
    overflow-x: auto;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
  }

  .lib-genres::-webkit-scrollbar {
    display: none;
  }

  .lib-list {
    grid-template-columns: 1fr;
    max-height: 40dvh;
  }

  .lib-bar {
    flex-wrap: wrap;
    row-gap: 5px;
  }

  .lib-now {
    order: 3;
    flex: 1 1 100%;
  }

  .lib-item {
    min-height: 46px;
  }

  .transport {
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .card {
    min-height: 0;
    padding: 10px 11px;
  }

  .transport-card {
    grid-column: 1 / -1;
    min-height: 74px;
    padding: 10px 12px;
    gap: 14px;
  }

  .tempo-card {
    grid-column: 1 / -1;
  }

  .scope-card {
    display: none;
  }

  .play-btn {
    width: 50px;
    height: 50px;
  }

  .play-btn .icon-play {
    width: 26px;
    height: 26px;
  }

  .stop-btn {
    width: 40px;
    height: 40px;
  }

  .tempo-row {
    margin: 7px 0 6px;
  }

  .step-btn {
    height: 36px;
  }

  .tempo-input {
    font-size: 26px;
  }

  .swing-card .value,
  .volume-card .value {
    font-size: 10px;
  }

  .sequencer {
    padding: 7px 6px 6px;
    box-shadow: 3px 3px 0 rgba(0, 0, 0, 0.36);
  }

  .seq-head {
    min-height: 22px;
    padding-bottom: 3px;
    margin-bottom: 2px;
  }

  .seq-head-label {
    padding-left: 5px;
    font-size: 7px;
  }

  .step-num {
    padding: 4px 0 3px;
    font-size: 7px;
  }

  .track-row {
    padding: var(--row-pad) 2px;
  }

  .track-label {
    grid-template-columns: 3px minmax(0, 1fr);
    grid-template-rows: auto auto;
    align-items: center;
    row-gap: 3px;
    column-gap: 6px;
    min-height: var(--pad-h);
  }

  .track-bar {
    grid-row: 1 / span 2;
  }

  .track-meta {
    gap: 0;
  }

  .track-led {
    display: none;
  }

  .track-name {
    font-size: 9.5px;
    letter-spacing: 0.015em;
  }

  .track-sub {
    display: none;
  }

  .track-actions {
    grid-column: 2;
    justify-self: start;
    align-self: center;
    gap: 3px;
  }

  .mini-toggle {
    width: 25px;
    height: 17px;
    font-size: 9px;
  }

  .cell::before {
    top: 2px;
    left: 2px;
    width: 3px;
    height: 3px;
  }

  .note .note-name,
  .note:hover .note-name {
    display: none;
  }

  .note.is-on .note-name {
    display: none;
  }

  .note-label {
    padding-right: 0;
    font-size: 7.5px;
  }

  .section-rule {
    gap: 6px;
    margin: 3px 2px 2px;
    font-size: 6.5px;
  }

  .seq-foot {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
    margin-top: 6px;
    padding-top: 6px;
    font-size: 8.5px;
  }

  .seq-hint-right {
    white-space: normal;
  }

  .footer {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    font-size: 8.5px;
  }
}

@media (max-width: 480px) {
  .brand-sub {
    max-width: 230px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .top-actions .btn {
    font-size: 9.5px;
    letter-spacing: 0;
  }

  .dialog-inner {
    padding: 14px 13px 13px;
    gap: 11px;
  }

  .dialog-head h2 {
    font-size: 13px;
  }

  .bank-item {
    align-items: stretch;
    flex-direction: column;
    gap: 7px;
  }

  .bank-item-actions {
    justify-content: flex-end;
  }

  .bank-list {
    max-height: 260px;
  }

  .lib-item {
    grid-template-columns: auto minmax(0, 1fr);
    row-gap: 4px;
  }

  .lib-side {
    grid-column: 2;
    flex-direction: row;
    align-items: center;
    gap: 6px;
  }
}

@media (max-width: 380px) {
  :root {
    --label-w: 80px;
    --notes-w: 20px;
    --row-gap-x: 4px;
  }

  .track-name {
    font-size: 9px;
  }

  .mini-toggle {
    width: 23px;
  }

  .note-label {
    font-size: 7px;
  }

  .top-actions .btn {
    font-size: 9px;
    gap: 4px;
    padding-left: 3px;
    padding-right: 3px;
  }

  .btn-icon {
    width: 11px;
    height: 11px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
