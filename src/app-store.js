// Picks where the app keeps its data and exposes it to the screens.
// With a Firebase config in www/firebase-config.js: shared online database
// (Cloud Firestore), signed in anonymously, works offline and syncs later.
// Without one: the phone's own storage (see www/store.js).
import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, onAuthStateChanged } from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentSingleTabManager,
  doc, collection, getDoc, setDoc, updateDoc, deleteDoc, addDoc,
  query, orderBy, limit, onSnapshot,
} from "firebase/firestore";

const cfg = window.ND_FIREBASE_CONFIG;
const hasConfig = cfg && cfg.apiKey && cfg.projectId && !String(cfg.apiKey).startsWith("PASTE");

if (!hasConfig) {
  window.ndMode = "local";
} else {
  window.ndMode = "shared";
  const app = initializeApp(cfg);
  const fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager() }) });
  const auth = getAuth(app);
  const ready = new Promise((resolve, reject) => {
    const off = onAuthStateChanged(auth, u => { if (u) { off(); resolve(u); } });
    signInAnonymously(auth).catch(reject);
  });

  // Groups this phone has created or joined. Group ids double as invite codes;
  // the database rules do not allow listing all groups, so a group can only be
  // opened by someone who has its code.
  const JOINED = "nd.joined";
  const getJoined = () => { try { return JSON.parse(localStorage.getItem(JOINED) || "[]"); } catch { return []; } };
  const setJoined = ids => { try { localStorage.setItem(JOINED, JSON.stringify([...new Set(ids)])); } catch {} groupWatchers.forEach(w => w()); };
  const groupWatchers = new Set();

  const wrapDoc = d => ({ id: d.id, exists: d.exists(), data: () => d.data(), metadata: d.metadata });
  const wrapQuery = s => ({ docs: s.docs.map(wrapDoc), size: s.size, empty: s.empty, docChanges: () => s.docChanges(), metadata: s.metadata });
  const toErr = e => ({ code: e && e.code === "permission-denied" ? "invalid_argument" : e && e.code === "resource-exhausted" ? "quota_exceeded" : "unavailable", message: String(e && e.message || e) });
  const guard = async fn => { await ready; try { return await fn(); } catch (e) { throw toErr(e); } };

  // Live list of joined groups, assembled from one subscription per group.
  function groupsQuery() {
    const self = {
      orderBy: () => self, limit: () => self,
      onSnapshot(next, error) {
        let subs = {}, rows = {}, dead = false;
        const emit = () => {
          const docs = Object.values(rows).filter(Boolean).sort((a, b) => (a.data().createdAt || 0) - (b.data().createdAt || 0));
          next({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: {} });
        };
        const sync = () => {
          if (dead) return;
          const ids = getJoined();
          Object.keys(subs).forEach(id => { if (!ids.includes(id)) { subs[id](); delete subs[id]; delete rows[id]; } });
          ids.forEach(id => {
            if (subs[id]) return;
            subs[id] = onSnapshot(doc(fs, "groups", id), d => { rows[id] = d.exists() ? wrapDoc(d) : null; emit(); }, () => { rows[id] = null; emit(); });
          });
          emit();
        };
        ready.then(() => { groupWatchers.add(sync); sync(); }, e => error && error(toErr(e)));
        return () => { dead = true; groupWatchers.delete(sync); Object.values(subs).forEach(u => u()); };
      },
    };
    return self;
  }

  function q(path, opts = {}) {
    const build = () => {
      const parts = [];
      if (opts.field) parts.push(orderBy(opts.field, opts.dir || "asc"));
      if (opts.n) parts.push(limit(opts.n));
      return query(collection(fs, path), ...parts);
    };
    return {
      orderBy: (field, dir) => q(path, { ...opts, field, dir }),
      limit: n => q(path, { ...opts, n }),
      onSnapshot(next, error) {
        let off = null, dead = false;
        ready.then(() => { if (!dead) off = onSnapshot(build(), s => next(wrapQuery(s)), e => error && error(toErr(e))); }, e => error && error(toErr(e)));
        return () => { dead = true; if (off) off(); };
      },
    };
  }

  function docRef(path) {
    return {
      id: path.split("/").pop(), path,
      get: () => guard(async () => wrapDoc(await getDoc(doc(fs, path)))),
      set: data => guard(() => setDoc(doc(fs, path), data)),
      update: data => guard(() => updateDoc(doc(fs, path), data)),
      delete: () => guard(() => deleteDoc(doc(fs, path))),
      collection: sub => colRef(path + "/" + sub),
    };
  }

  function colRef(path) {
    const base = path === "groups" ? groupsQuery() : q(path);
    return Object.assign({}, base, {
      path,
      doc: id => docRef(path + "/" + (id || doc(collection(fs, path)).id)),
      add: data => guard(async () => {
        const r = await addDoc(collection(fs, path), data);
        if (path === "groups") setJoined([...getJoined(), r.id]);
        return docRef(path + "/" + r.id);
      }),
    });
  }

  const db = { collection: colRef, doc: docRef };
  window.claude = { use: async name => (name === "db" ? db : null) };

  window.nd = {
    async join(code) {
      const id = String(code || "").trim();
      if (!/^[A-Za-z0-9]{10,40}$/.test(id)) return "That code doesn't look right. Check it and try again.";
      try {
        await ready;
        const d = await getDoc(doc(fs, "groups", id));
        if (!d.exists()) return "No group has that code.";
        setJoined([...getJoined(), id]);
        return null;
      } catch (e) { return "Could not join. Check your internet connection."; }
    },
    leave(id) { setJoined(getJoined().filter(x => x !== id)); },
  };
}
