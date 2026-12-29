const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13) || (major === 23 && minor < 4)) {
  console.error('当前 Node.js ' + process.version + '，请使用 22.13+ 或 24 LTS。');
  process.exitCode = 1;
} else {
  const { run } = await import('./lib/cli.mjs');
  await run(...process.argv.slice(2));
}
