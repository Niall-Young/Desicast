import lucide from "./design-assets/lucide-row.svg?url";
import lucideDark from "./library-marks/lucide-dark.svg?url";
import tabler from "./design-assets/tabler-row.svg?url";
import unicons from "./design-assets/unicons-row.svg?url";
import mingcute from "./design-assets/mingcute-row.svg?url";
import material from "./design-assets/material-row.svg?url";
import eva from "./design-assets/eva-row.svg?url";
import ri from "./design-assets/remix-row.svg?url";

import antDesign from "./library-marks/ant-design.svg?url";
import bi from "./library-marks/bi.svg?url";
import bx from "./library-marks/bx.svg?url";
import carbon from "./library-marks/carbon.svg?url";
import carbonDark from "./library-marks/carbon-dark.svg?url";
import fa from "./library-marks/fa.svg?url";
import faDark from "./library-marks/fa-dark.svg?url";
import feather from "./library-marks/feather.svg?url";
import featherDark from "./library-marks/feather-dark.svg?url";
import flowbite from "./library-marks/flowbite.svg?url";
import fluent from "./library-marks/fluent.svg?url";
import fluentEmoji from "./library-marks/fluent-emoji.svg?url";
import fluentEmojiFlat from "./library-marks/fluent-emoji-flat.svg?url";
import heroicons from "./library-marks/heroicons.svg?url";
import hugeicons from "./library-marks/hugeicons.svg?url";
import hugeiconsDark from "./library-marks/hugeicons-dark.svg?url";
import iconPark from "./library-marks/icon-park.svg?url";
import iconoir from "./library-marks/iconoir.svg?url";
import iconoirDark from "./library-marks/iconoir-dark.svg?url";
import ion from "./library-marks/ion.svg?url";
import logos from "./library-marks/logos.svg?url";
import majesticons from "./library-marks/majesticons.svg?url";
import materialSymbols from "./library-marks/material-symbols.svg?url";
import mdi from "./library-marks/mdi.svg?url";
import mynaui from "./library-marks/mynaui.svg?url";
import mynauiDark from "./library-marks/mynaui-dark.svg?url";
import noto from "./library-marks/noto.svg?url";
import octicon from "./library-marks/octicon.svg?url";
import octiconDark from "./library-marks/octicon-dark.svg?url";
import openmoji from "./library-marks/openmoji.svg?url";
import ph from "./library-marks/ph.svg?url";
import prime from "./library-marks/prime.svg?url";
import proicons from "./library-marks/proicons.svg?url";
import proiconsDark from "./library-marks/proicons-dark.svg?url";
import radixIcons from "./library-marks/radix-icons.svg?url";
import radixIconsDark from "./library-marks/radix-icons-dark.svg?url";
import si from "./library-marks/si.svg?url";
import siDark from "./library-marks/si-dark.svg?url";
import simpleIcons from "./library-marks/simple-icons.svg?url";
import simpleIconsDark from "./library-marks/simple-icons-dark.svg?url";
import solar from "./library-marks/solar.svg?url";
import streamline from "./library-marks/streamline.svg?url";
import tdesign from "./library-marks/tdesign.svg?url";
import twemoji from "./library-marks/twemoji.svg?url";
import vscodeIcons from "./library-marks/vscode-icons.svg?url";

export interface LibraryMarkAsset {
  mark: string;
  darkMark?: string;
}

const canonicalMarks: Record<string, LibraryMarkAsset> = {
  lucide: { mark: lucide, darkMark: lucideDark },
  tabler: { mark: tabler },
  uil: { mark: unicons },
  mingcute: { mark: mingcute },
  ic: { mark: material },
  eva: { mark: eva },
  ri: { mark: ri },
  "material-symbols": { mark: materialSymbols },
  ph: { mark: ph },
  heroicons: { mark: heroicons },
  solar: { mark: solar },
  hugeicons: { mark: hugeicons, darkMark: hugeiconsDark },
  iconoir: { mark: iconoir, darkMark: iconoirDark },
  mdi: { mark: mdi },
  fluent: { mark: fluent },
  carbon: { mark: carbon, darkMark: carbonDark },
  bi: { mark: bi },
  "ant-design": { mark: antDesign },
  ion: { mark: ion },
  feather: { mark: feather, darkMark: featherDark },
  "radix-icons": { mark: radixIcons, darkMark: radixIconsDark },
  octicon: { mark: octicon, darkMark: octiconDark },
  fa: { mark: fa, darkMark: faDark },
  bx: { mark: bx },
  majesticons: { mark: majesticons },
  tdesign: { mark: tdesign },
  proicons: { mark: proicons, darkMark: proiconsDark },
  mynaui: { mark: mynaui, darkMark: mynauiDark },
  si: { mark: si, darkMark: siDark },
  "simple-icons": { mark: simpleIcons, darkMark: simpleIconsDark },
  logos: { mark: logos },
  "fluent-emoji": { mark: fluentEmoji },
  "fluent-emoji-flat": { mark: fluentEmojiFlat },
  noto: { mark: noto },
  twemoji: { mark: twemoji },
  "icon-park": { mark: iconPark },
  flowbite: { mark: flowbite },
  "vscode-icons": { mark: vscodeIcons },
  openmoji: { mark: openmoji },
  streamline: { mark: streamline },
  prime: { mark: prime },
};

const familyAliases: Record<string, keyof typeof canonicalMarks> = {
  "lucide-lab": "lucide",
  "lucide-extended": "lucide",
  uim: "uil",
  uis: "uil",
  uit: "uil",
  "material-symbols-light": "material-symbols",
  "heroicons-solid": "heroicons",
  "heroicons-outline": "heroicons",
  "mdi-light": "mdi",
  "fluent-color": "fluent",
  "fluent-mdl2": "fluent",
  "fluent-emoji-high-contrast": "fluent-emoji",
  "fa-solid": "fa",
  "fa-regular": "fa",
  "fa-brands": "fa",
  "fa6-solid": "fa",
  "fa6-regular": "fa",
  "fa6-brands": "fa",
  "fa7-solid": "fa",
  "fa7-regular": "fa",
  "fa7-brands": "fa",
  bxs: "bx",
  bxl: "bx",
  boxicons: "bx",
  "noto-v1": "noto",
  "icon-park-outline": "icon-park",
  "icon-park-solid": "icon-park",
  "icon-park-twotone": "icon-park",
  "streamline-color": "streamline",
  "streamline-ultimate": "streamline",
  "streamline-sharp": "streamline",
  "streamline-flex": "streamline",
  "streamline-plump": "streamline",
  "streamline-logos": "streamline",
  "streamline-emojis": "streamline",
  "streamline-pixel": "streamline",
};

export function resolvePublicLibraryMark(
  id: string,
): LibraryMarkAsset | undefined {
  return canonicalMarks[id] ?? canonicalMarks[familyAliases[id]];
}
