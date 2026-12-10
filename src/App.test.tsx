import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { App } from './App';

afterEach(cleanup);

// Só prova que cada rota monta; cada tarefa testa o seu componente (sem texto de stub aqui).
it.each(['/', '/integracao', '/c/0x7a3F000000000000000000000000000000009c21/1'])('rota %s monta', (rota) => {
  const { container } = render(<MemoryRouter initialEntries={[rota]}><App /></MemoryRouter>);
  expect(container.innerHTML).not.toBe('');
});
