import { Route, Routes } from 'react-router-dom';
import { Assistente } from './telas/assistente/Assistente';
import { Integracao } from './telas/integracao/Integracao';
import { PaginaPublica } from './telas/publica/PaginaPublica';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Assistente />} />
      <Route path="/integracao" element={<Integracao />} />
      <Route path="/c/:contrato/:id" element={<PaginaPublica />} />
    </Routes>
  );
}
