/* Where the editor reads and saves pages.
 *   local:  "Edit website.cmd" is running (scripts/edit-server.ps1); pages are files on this computer.
 *   GitHub: the published editor; saving makes one commit on main, and the deploy workflow publishes it.
 * Both have load(paths) -> {path: source} and save(paths, message, rebuild, images). images: {path: Blob}, new files only.
 */
(function (root) {
"use strict";
const REPO = "SmartSolarVN/smartsolar-landing-page", BRANCH = "main";

async function each(paths, get) {
  return Object.fromEntries(await Promise.all(paths.map(async p => [p, await get(p)])));
}

const base64 = blob => new Promise((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(r.result.slice(r.result.indexOf(",") + 1));
  r.onerror = () => fail(new Error("Can't read the image."));
  r.readAsDataURL(blob);
});

const local = {
  local: true,
  load: paths => each(paths, async p => {
    const r = await fetch("/" + p, { cache: "no-store" });
    if (!r.ok) throw new Error("Can't open " + p);
    return r.text();
  }),
  /* rebuild(files) makes the new sources from the current ones, in case a file changed meanwhile */
  async save(paths, message, rebuild, images = {}) {
    for (const [path, blob] of Object.entries(images)) {
      const r = await fetch("/__editor/image?path=" + encodeURIComponent(path), { method: "POST", headers: { "Content-Type": blob.type, "X-Site-Editor": "1" }, body: blob });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "The image couldn't be written. Close the black window, open \"Edit website.cmd\" again and retry.");
    }
    const files = rebuild(await this.load(paths));
    const r = await fetch("/__editor/save", { method: "POST", headers: { "Content-Type": "application/json", "X-Site-Editor": "1" },
      body: JSON.stringify({ files: Object.entries(files).map(([path, content]) => ({ path, content })) }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "The files couldn't be written.");
    return files;
  }
};

function github(token) {
  /* the key lives only in this closure: other scripts on the site can read localStorage, not this */
  async function api(path, opts = {}) {
    let r;
    try {
      r = await fetch("https://api.github.com/repos/" + REPO + path, { cache: "no-store", ...opts,
        headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", Authorization: "Bearer " + token, ...opts.headers } });
    } catch { throw new Error("Can't reach GitHub. Check your internet connection."); }
    if (r.ok) return r;
    const e = new Error(r.status === 401 ? "GitHub didn't accept this key. It may be mistyped or expired."
      : r.status === 403 || r.status === 404 ? "This key isn't allowed to edit the website. It needs access to " + REPO + " with Contents: Read and write."
      : "GitHub couldn't save this (error " + r.status + "). Try again.");
    e.status = r.status;
    throw e;
  }
  const json = async (path, body, method = "POST") => (await api(path, body ? { method, body: JSON.stringify(body) } : {})).json();
  const head = async () => (await json("/git/ref/heads/" + BRANCH)).object.sha;
  const at = (paths, sha) => each(paths, async p =>
    (await api("/contents/" + p + "?ref=" + sha, { headers: { Accept: "application/vnd.github.raw+json" } })).text());
  return {
    local: false,
    async load(paths) {
      const repo = await json("");
      if (!repo.permissions || !repo.permissions.push) throw new Error("This key can read the website but not change it. It needs Contents: Read and write.");
      return at(paths, await head());
    },
    async save(paths, message, rebuild, images = {}) {
      const added = [];
      for (const [path, blob] of Object.entries(images))
        added.push({ path, mode: "100644", type: "blob", sha: (await json("/git/blobs", { content: await base64(blob), encoding: "base64" })).sha });
      for (let attempt = 1; ; attempt++) {
        const parent = await head(), files = rebuild(await at(paths, parent));
        const tree = await json("/git/trees", { base_tree: (await json("/git/commits/" + parent)).tree.sha,
          tree: Object.entries(files).map(([path, content]) => ({ path, mode: "100644", type: "blob", content })).concat(added) });
        const commit = await json("/git/commits", { message, tree: tree.sha, parents: [parent] });
        try { await json("/git/refs/heads/" + BRANCH, { sha: commit.sha, force: false }, "PATCH"); return files; }
        catch (e) { if (e.status !== 422 || attempt === 3) throw e; } /* someone else saved a moment ago: redo on top of theirs */
      }
    }
  };
}

async function detect() {
  try { const r = await fetch("/__editor/status", { cache: "no-store" }); if (r.ok && (await r.json()).local) return local; } catch { /* published site */ }
  return null;
}
root.SiteStore = { detect, github };
})(window);
