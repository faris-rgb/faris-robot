// Zonder Apple-account tekenen we de app "ad hoc", anders start hij niet op Macs met een Apple-chip.
const { execFileSync } = require('child_process');
const path = require('path');
exports.default = async ctx => {
  if (ctx.electronPlatformName !== 'darwin') return;
  // Alleen de samengevoegde app (Apple-chip + Intel) tekenen, niet de tussenversies.
  if (/-temp$/.test(ctx.appOutDir)) return;
  const appPad = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.app');
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPad], { stdio: 'inherit' });
};
