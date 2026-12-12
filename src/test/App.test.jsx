import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppProvider } from '../context/AppContext';
import { AppRoutes } from '../App';
import { RiskBadge } from '../components/RiskBadge';
import { ScoreGauge } from '../components/ScoreGauge';

describe('Aahar_Netra UI & Accessibility Components', () => {
  it('renders Landing page with Trinetra Tandav branding and Scan CTA', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>
    );
    expect(await screen.findByText('Know What You Consume.')).toBeInTheDocument();
    expect(screen.getAllByText(/Scan a Product/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/@trinetra_tandav/i).length).toBeGreaterThan(0);
  });

  it('switches language to Hindi via accessible selector', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/']}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>
    );
    await screen.findByText('Know What You Consume.');
    const select = screen.getByLabelText('Language selector');
    fireEvent.change(select, { target: { value: 'hi' } });
    expect(await screen.findByText('जानें कि आप क्या उपयोग कर रहे हैं।')).toBeInTheDocument();
  });

  it('renders RiskBadge with text label and ScoreGauge handling insufficient data', () => {
    render(
      <>
        <RiskBadge classification="Low concern" />
        <ScoreGauge
          healthScore={{
            rule_version: 'v1.0.0',
            overall_score: null,
            band: 'Insufficient data',
            band_disclaimer: 'Informational indicator only.',
            data_confidence_label: 'low',
            data_confidence_score: 20,
            is_sufficient_data: false,
          }}
        />
      </>
    );
    expect(screen.getByText('Low concern')).toBeInTheDocument();
    expect(screen.getByText('Insufficient data')).toBeInTheDocument();
  });
});
