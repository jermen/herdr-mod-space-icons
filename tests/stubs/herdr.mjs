// Stand-in for the "herdr" module: each test sets globalThis.herdrStub.
const stub = () => globalThis.herdrStub;

export const appHome = () => stub().appHome;
export const checking = () => stub().checking;
export const settings = () => stub().settings ?? {};
export const exec = (...args) => stub().exec(...args);
export const hc = async () => ({ code: 0, stdout: '{"machines":[]}', stderr: "" });
export const watchFolder = (path) => stub().watchFolder(path);
export const spaces = () => stub().spaces;
export const machines = () => [];
export const panes = () => [];
export const layout = () => ({ id: "root", children: [{ id: "sidebar", size: { px: 268 }, children: [] }] });
export const window = () => ({ active: false });
export const theme = () => new Proxy({}, { get: (_t, name) => `#${String(name)}` });
export const shared = (key) => stub().shared[key] ?? null;
export const setShared = (key, value) => { stub().shared[key] = value; return null; };
export const run = (name, args) => { stub().ran.push([name, args]); return null; };
export const openOverlay = () => "overlay-1";
