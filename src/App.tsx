import { useEffect, useState } from 'react';
import { DataProvider } from './data';
import { useRoute, useStore } from './store';
import Header, { BottomTabs } from './components/Header';
import Search from './components/Search';
import Toast from './components/Toast';
import { Burst } from './components/Disclose';
import { useViewportLock } from './viewport';
import Quests from './views/Quests';
import Items from './views/Items';
import Dungeons from './views/Dungeons';
import Discoveries from './views/Discoveries';
import Leveling from './views/Leveling';
export default function App() {
  const theme = useStore(s => s.theme);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  return <DataProvider><Shell /></DataProvider>;
}
function Shell() {
  const { section, parts } = useRoute();
  const [search, setSearch] = useState(false);
  useViewportLock();
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(s => !s); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  return (
    <div className="app-shell">
      <Header section={section} onSearch={() => setSearch(true)} compact={false} />
      <main className="page-enter" key={section}>
        {section === 'quests' && <Quests parts={parts} />}
        {section === 'items' && <Items parts={parts} />}
        {section === 'dungeons' && <Dungeons parts={parts} />}
        {section === 'discoveries' && <Discoveries parts={parts} />}
        {section === 'leveling' && <Leveling parts={parts} />}
      </main>
      <BottomTabs section={section} />
      {search && <Search onClose={() => setSearch(false)} />}
      <Toast />
      <Burst />
    </div>
  );
}
