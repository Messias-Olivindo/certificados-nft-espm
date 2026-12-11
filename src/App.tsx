import { Navigate, Route, Routes } from 'react-router-dom';
import { usarCarteiraViva } from './sessao/carteira';
import { CriarStub } from './telas/inicio/CriarStub';
import { EmitirModulo } from './telas/inicio/EmitirModulo';
import { Inicio } from './telas/inicio/Inicio';
import { ProvaModulo } from './telas/inicio/ProvaModulo';
import { PublicarModulo } from './telas/inicio/PublicarModulo';
import { Integracao } from './telas/integracao/Integracao';
import { PaginaPublica } from './telas/publica/PaginaPublica';

export function App() {
  usarCarteiraViva();
  return (
    <Routes>
      <Route path="/" element={<Inicio />} />
      <Route path="/criar" element={<CriarStub />} />
      <Route path="/publicar" element={<PublicarModulo />} />
      <Route path="/emitir" element={<EmitirModulo />} />
      <Route path="/prova" element={<ProvaModulo />} />
      <Route path="/c/:contrato/:id" element={<PaginaPublica />} />
      <Route path="/integracao" element={<Integracao />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
