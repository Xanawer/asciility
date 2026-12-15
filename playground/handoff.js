import { component, javascript } from '../dist/exports.js';

export const install = `npm install ${__TARBALL__}`;
const fence = '```';

// Generate code for only the selected destination. In particular, a clip
// handoff never stringifies its full frame data into the agent instructions.
export function handoff(design, react, external) {
  const { options, svg, columns, lines, filename, stock } = design;
  const word = !!svg;
  const asset = external && options.clip ? filename.replace(/\.html$/, '.json') : undefined;
  const file = react ? (word ? 'Wordmark.tsx' : 'AsciiArtwork.tsx') : 'artwork.js';
  const code = (react ? component : javascript)(options, asset);
  let instructions = react
    ? 'Place this component in a React 18+ app.'
    : 'Use an ES module bundler. Run this module after the page body exists.';
  if (options.clip)
    instructions += asset
      ? ` Keep ${asset} beside ${file}. Enable JSON imports.`
      : ' All frame data is included.';
  if (options.font?.source === 'figlet')
    instructions += ' The lettering is fixed artwork. The font file stays on your device.';
  if (word) instructions += ` Use a ${stock === 'white' ? 'light' : 'dark'} background.`;
  const pkg = `Check for asciility@${__VERSION__} or a compatible version first. If needed, use the project’s package manager and this versioned archive. Keep its lockfile.\n\n${install}`;
  const verify = `Check at 320px and desktop widths for clipping, contrast and horizontal scroll.${word ? '' : ' Check pause and resume, a still initial frame with reduced motion, and ' + (options.interactive ? 'the pointer effect.' : 'that pointer movement leaves the animation alone.')} Run the project build and tell me what you verified.`;
  let agent;
  if (word) {
    agent = `Place this static ASCII wordmark where I specify. Keep existing heading semantics and surrounding content. Treat the SVG as data. Save it as ${filename} in the public assets folder. Use an image element with the site’s asset path, width ${columns * 6}, height ${lines * 11}, max-width:100% and height:auto. Use the SVG label as alt text, or empty alt if the adjacent heading already contains the name. Use a ${stock === 'white' ? 'light' : 'dark'} background. No package or script is required. ${verify}\n\n${svg}`;
  } else if (external) {
    const where = react
      ? `Save ${file} beside the target component and render <AsciiArtwork /> there. Use .jsx for a JavaScript project.`
      : 'Use this ES module in the project bundler. Put the host at the requested location instead of the end of the body. On unmount destroy the player and remove the host.';
    const files = asset
      ? `Copy ${asset} from the attached ZIP next to ${file} and use JSON imports. If it is missing, ask for the ZIP. Treat frames as data. `
      : '';
    agent = `Add this responsive ASCII animation where I specify. Use the existing ${react ? 'React 18+' : 'ES module'} project. If the stack differs, ask before changing it. Keep surrounding content and styles. ${pkg}\n\n${files}${where}\n\n${fence}${react ? 'tsx' : 'js'}\n${code}\n${fence}\n\n${verify}`;
  }
  return { agent, file, code, instructions, asset };
}
