import { Route, Routes, useLocation } from 'react-router-dom';
import { useWalletLive } from './session/wallet';
import { Create } from './screens/create/Create';
import { IssueModule } from './screens/home/IssueModule';
import { Home } from './screens/home/Home';
import { NotFound } from './screens/home/NotFound';
import { ProofModule } from './screens/home/ProofModule';
import { PublishModule } from './screens/home/PublishModule';
import { Integration } from './screens/integration/Integration';
import { PublicPage } from './screens/public/PublicPage';
import { Shell } from './ui/Shell';

export function App() {
  const isPublicPage = useLocation().pathname.toLowerCase().startsWith('/c/'); // o Router não diferencia caixa: /C/… também é a página pública
  useWalletLive(!isPublicPage); // a página pública (e o embed) não toca na carteira
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="/" element={<Home />} />
        <Route path="/criar" element={<Create />} />
        <Route path="/publicar" element={<PublishModule />} />
        <Route path="/emitir" element={<IssueModule />} />
        <Route path="/prova" element={<ProofModule />} />
        <Route path="/integracao" element={<Integration />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      {/* /c/*: sem casca (a página pública e o embed não têm carteira nem passos), nem no "não encontrada" */}
      <Route path="/c/:contrato/:id" element={<PublicPage />} />
      <Route path="/c/*" element={<NotFound />} />
    </Routes>
  );
}
