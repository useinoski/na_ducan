// Storage layer for the Android app.
// The screens (index.html) talk to a small document-store API:
//   db.collection(path) / db.doc(path), .doc(id), .add(), .set(), .delete(),
//   .orderBy(), .limit(), .onSnapshot()
// This file provides that API on the phone's own storage. A shared
// (Firebase) version can replace it without touching the screens.
(function () {
  if (window.ndMode === "shared") return;
  const KEY = "nd.db.v1";
  let docs = {};
  try { docs = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { docs = {}; }
  const listeners = new Set();

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(docs)); } catch {} };
  const notify = () => listeners.forEach(l => l());
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const snapDoc = (id, data) => ({ id, exists: !!data, data: () => data && { ...data }, metadata: { fromCache: false, hasPendingWrites: false } });

  function query(colPath, opts = {}) {
    const run = () => {
      const prefix = colPath + "/";
      let rows = Object.keys(docs)
        .filter(p => p.startsWith(prefix) && !p.slice(prefix.length).includes("/"))
        .map(p => ({ id: p.slice(prefix.length), data: docs[p] }));
      if (opts.field) {
        const dir = opts.dir === "desc" ? -1 : 1;
        rows.sort((a, b) => {
          const x = a.data[opts.field], y = b.data[opts.field];
          return x === y ? 0 : (x > y ? dir : -dir);
        });
      }
      if (opts.n) rows = rows.slice(0, opts.n);
      const out = rows.map(r => snapDoc(r.id, r.data));
      return { docs: out, size: out.length, empty: !out.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } };
    };
    return {
      orderBy: (field, dir) => query(colPath, { ...opts, field, dir }),
      limit: n => query(colPath, { ...opts, n }),
      get: async () => run(),
      onSnapshot(next) {
        const l = () => next(run());
        listeners.add(l);
        setTimeout(l, 0);
        return () => listeners.delete(l);
      },
    };
  }

  function docRef(path) {
    return {
      id: path.split("/").pop(),
      path,
      get: async () => snapDoc(path.split("/").pop(), docs[path]),
      set: async data => { docs[path] = JSON.parse(JSON.stringify(data)); save(); notify(); },
      update: async data => { if (!docs[path]) throw { code: "invalid_argument", message: "missing" }; docs[path] = { ...docs[path], ...data }; save(); notify(); },
      delete: async () => { delete docs[path]; save(); notify(); },
      collection: sub => colRef(path + "/" + sub),
    };
  }

  function colRef(path) {
    return Object.assign(query(path), {
      path,
      doc: id => docRef(path + "/" + (id || newId())),
      add: async data => { const r = docRef(path + "/" + newId()); await r.set(data); return r; },
    });
  }

  const db = { collection: colRef, doc: docRef };
  // Same entry point the screens already use.
  window.claude = { use: async name => (name === "db" ? db : null) };
})();
