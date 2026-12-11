import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the travel agency banner', () => {
  render(<App />);
  expect(screen.getByText(/welcome to travel chill agency/i)).toBeInTheDocument();
});
