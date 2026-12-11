import { Route, Routes, useLocation } from 'react-router-dom';
import { usarCarteiraViva } from './sessao/carteira';
import { CriarStub } from './telas/inicio/CriarStub';
import { EmitirModulo } from './telas/inicio/EmitirModulo';
import { Inicio } from './telas/inicio/Inicio';
import { NaoEncontrada } from './telas/inicio/NaoEncontrada';
import { ProvaModulo } from './telas/inicio/ProvaModulo';
import { PublicarModulo } from './telas/inicio/PublicarModulo';
import { Integracao } from './telas/integracao/Integracao';
import { PaginaPublica } from './telas/publica/PaginaPublica';

export function App() {
  const publica = useLocation().pathname.toLowerCase().startsWith('/c/'); // o Router não diferencia caixa: /C/… também é a página pública
  usarCarteiraViva(!publica); // a página pública (e o embed) não toca na carteira
  return (
    <Routes>
      <Route path="/" element={<Inicio />} />
      <Route path="/criar" element={<CriarStub />} />
      <Route path="/publicar" element={<PublicarModulo />} />
      <Route path="/emitir" element={<EmitirModulo />} />
      <Route path="/prova" element={<ProvaModulo />} />
      <Route path="/c/:contrato/:id" element={<PaginaPublica />} />
      <Route path="/integracao" element={<Integracao />} />
      <Route path="*" element={<NaoEncontrada />} />
    </Routes>
  );
}
