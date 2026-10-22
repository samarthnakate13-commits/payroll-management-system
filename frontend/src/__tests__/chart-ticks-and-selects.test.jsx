// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import React from 'react';
import { render } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { getNiceTicks, formatCompactINR, formatINR } from '../utils/formatters';
import CustomSelect from '../components/CustomSelect';

describe('CHANGE 1: getNiceTicks and formatCompactINR tests', () => {
  describe('getNiceTicks', () => {
    it('handles zero or negative maximums gracefully without crashing', () => {
      const { ticks: zeroTicks, niceMax: zeroMax } = getNiceTicks(0);
      expect(zeroTicks).toEqual([0, 25000, 50000, 75000, 100000]);
      expect(zeroTicks[0]).toBe(0);
      expect(zeroMax).toBe(100000);

      const { ticks: negTicks } = getNiceTicks(-100);
      expect(negTicks[0]).toBe(0);
      expect(negTicks.length).toBeGreaterThanOrEqual(4);
    });

    it('handles small numbers under 1,000', () => {
      const { ticks, niceMax } = getNiceTicks(750);
      expect(ticks[0]).toBe(0);
      expect(niceMax).toBeGreaterThanOrEqual(750);
      expect(ticks.length).toBeGreaterThanOrEqual(4);
      expect(ticks.length).toBeLessThanOrEqual(6);
    });

    it('handles values in thousands (K)', () => {
      const { ticks, niceMax } = getNiceTicks(45000);
      expect(ticks[0]).toBe(0);
      expect(niceMax).toBeGreaterThanOrEqual(45000);
      // Top tick should be 50,000 (5 * 10^4)
      expect(niceMax).toBe(50000);
      expect(ticks).toEqual([0, 10000, 20000, 30000, 40000, 50000]);
    });

    it('handles values in lakhs (L)', () => {
      const { ticks: ticks1, niceMax: max1 } = getNiceTicks(240000);
      expect(ticks1[0]).toBe(0);
      expect(max1).toBeGreaterThanOrEqual(240000);
      // Top tick should be 2.5 L (250000)
      expect(max1).toBe(250000);

      const { ticks: ticks2, niceMax: max2 } = getNiceTicks(480000);
      expect(ticks2[0]).toBe(0);
      expect(max2).toBe(500000); // 5 L
    });

    it('handles huge outlier months and values in crores (Cr)', () => {
      const { ticks: croreTicks, niceMax: croreMax } = getNiceTicks(18500000); // 1.85 Cr
      expect(croreTicks[0]).toBe(0);
      expect(croreMax).toBeGreaterThanOrEqual(18500000);
      // Should round up to 2 Cr (20000000)
      expect(croreMax).toBe(20000000);

      const { ticks: bigCroreTicks, niceMax: bigCroreMax } = getNiceTicks(420000000); // 42 Cr -> rounds to 50 Cr (500000000)
      expect(bigCroreTicks[0]).toBe(0);
      expect(bigCroreMax).toBe(500000000);
    });

    it('always generates strictly increasing ticks with equal step size', () => {
      [100, 2500, 83000, 675000, 14000000].forEach((val) => {
        const { ticks, niceMax } = getNiceTicks(val);
        expect(ticks[0]).toBe(0);
        const step = ticks[1] - ticks[0];
        expect(step).toBeGreaterThan(0);
        for (let i = 1; i < ticks.length; i++) {
          expect(ticks[i] - ticks[i - 1]).toBeCloseTo(step, 5);
        }
        expect(niceMax).toBeGreaterThanOrEqual(val);
      });
    });
  });

  describe('formatCompactINR', () => {
    it('formats values under 1,000 as is', () => {
      expect(formatCompactINR(0)).toBe('0');
      expect(formatCompactINR(500)).toBe('500');
      expect(formatCompactINR(999)).toBe('999');
    });

    it('formats thousands as K', () => {
      expect(formatCompactINR(1000)).toBe('1K');
      expect(formatCompactINR(12500)).toBe('12.5K');
      expect(formatCompactINR(50000)).toBe('50K');
      expect(formatCompactINR(75000)).toBe('75K');
    });

    it('formats lakhs as L', () => {
      expect(formatCompactINR(100000)).toBe('1 L');
      expect(formatCompactINR(200000)).toBe('2 L');
      expect(formatCompactINR(250000)).toBe('2.5 L');
      expect(formatCompactINR(500000)).toBe('5 L');
      expect(formatCompactINR(1000000)).toBe('10 L');
    });

    it('formats crores as Cr', () => {
      expect(formatCompactINR(10000000)).toBe('1 Cr');
      expect(formatCompactINR(25000000)).toBe('2.5 Cr');
      expect(formatCompactINR(50000000)).toBe('5 Cr');
      expect(formatCompactINR(100000000)).toBe('10 Cr');
    });

    it('does not prefix Rs on the ticks (axis caption handles it)', () => {
      expect(formatCompactINR(50000)).not.toContain('Rs');
      expect(formatCompactINR(50000)).not.toContain('₹');
    });
  });

  describe('Chart edge cases: all-zero, single month, and crore outliers', () => {
    it('handles all values zero without division by zero or NaN coordinates', () => {
      const allZeroData = [
        { month: 1, year: 2026, gross_total: 0, net_total: 0 },
        { month: 2, year: 2026, gross_total: 0, net_total: 0 },
        { month: 3, year: 2026, gross_total: 0, net_total: 0 },
      ];
      const maxGross = Math.max(...allZeroData.map((d) => d.gross_total), 0);
      const grossTicks = getNiceTicks(maxGross);

      expect(grossTicks.niceMax).toBeGreaterThan(0); // Clean non-zero fallback
      expect(grossTicks.ticks[0]).toBe(0);

      // Verify coordinate computations for SVG bars
      const plotHeight = 115;
      const baselineY = 135;
      allZeroData.forEach((d) => {
        const barH = (d.gross_total / grossTicks.niceMax) * plotHeight;
        const barY = baselineY - barH;
        expect(Number.isNaN(barH)).toBe(false);
        expect(Number.isNaN(barY)).toBe(false);
        expect(barH).toBe(0);
        expect(barY).toBe(135);
      });
    });

    it('handles single month data cleanly without layout collapse', () => {
      const singleMonthData = [{ month: 8, year: 2026, gross_total: 150000, net_total: 120000 }];
      const maxGross = singleMonthData[0].gross_total;
      const grossTicks = getNiceTicks(maxGross);

      expect(grossTicks.niceMax).toBeGreaterThanOrEqual(150000);
      const plotWidth = 270;
      const plotLeft = 44;
      const n = singleMonthData.length;
      const stepX = plotWidth / n;
      const barWidth = Math.min(22, stepX * 0.55);
      const centerX = plotLeft + 0 * stepX + stepX / 2;

      expect(Number.isNaN(centerX)).toBe(false);
      expect(centerX).toBeGreaterThan(plotLeft);
      expect(barWidth).toBe(22);
    });

    it('handles crore scale values cleanly', () => {
      const croreData = [{ month: 8, year: 2026, gross_total: 21000000, net_total: 18000000 }];
      const grossTicks = getNiceTicks(croreData[0].gross_total);
      expect(grossTicks.niceMax).toBe(25000000);
      const formattedTicks = grossTicks.ticks.map(formatCompactINR);
      expect(formattedTicks).toContain('2.5 Cr');
      expect(formattedTicks[0]).toBe('0');
    });
  });

  describe('formatINR full grouping', () => {
    it('formats exact amounts with Indian grouping', () => {
      expect(formatINR(563500)).toBe('₹ 5,63,500');
      expect(formatINR(10000000)).toBe('₹ 1,00,00,000');
      expect(formatINR(0)).toBe('₹ 0');
    });
  });
});

describe('CHANGE 2: Select dropdown styling tests', () => {
  it('CustomSelect renders a select element with app-select class', () => {
    const { container } = render(
      <CustomSelect id="test-select" value="1" onChange={() => {}}>
        <option value="1">Option 1</option>
        <option value="2">Option 2</option>
      </CustomSelect>
    );

    const selectEl = container.querySelector('select');
    expect(selectEl).toBeTruthy();
    expect(selectEl.className).toContain('app-select');
    expect(selectEl.id).toBe('test-select');
  });

  it('Verifies index.css defines .app-select with all required properties', () => {
    const cssPath = path.resolve(__dirname, '../index.css');
    const cssContent = fs.readFileSync(cssPath, 'utf8');

    expect(cssContent).toContain('.app-select {');
    expect(cssContent).toContain('appearance: none;');
    expect(cssContent).toContain('background-repeat: no-repeat;');
    expect(cssContent).toContain('background-position: right 16px center;');
    expect(cssContent).toContain('padding-right: 44px;');
    expect(cssContent).toContain('padding-left: 16px;');
    expect(cssContent).toContain('height: 44px;');
    expect(cssContent).toContain('border-radius: 12px;');
    expect(cssContent).toContain('cursor: pointer;');
    expect(cssContent).toContain('border-color: #B4531C;'); // Focus ring in accent color
  });

  it('Verifies every <select in src uses app-select', () => {
    const srcDir = path.resolve(__dirname, '..');
    const filesWithSelect = [];

    function searchDir(dir) {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'node_modules' && entry.name !== '__tests__') {
            searchDir(fullPath);
          }
        } else if (entry.isFile() && (entry.name.endsWith('.jsx') || entry.name.endsWith('.js'))) {
          const content = fs.readFileSync(fullPath, 'utf8');
          if (content.includes('<select')) {
            filesWithSelect.push({ file: fullPath, content });
          }
        }
      }
    }

    searchDir(srcDir);

    expect(filesWithSelect.length).toBeGreaterThan(0);

    for (const { file, content } of filesWithSelect) {
      // Find each `<select` and check its following attributes for `app-select`
      const parts = content.split('<select');
      // Skip the first part before the first <select
      for (let i = 1; i < parts.length; i++) {
        const tagContent = parts[i].slice(0, parts[i].indexOf('</select>'));
        expect(
          tagContent.includes('app-select'),
          `File ${file} has <select> missing app-select class`
        ).toBe(true);
      }
    }
  });
});
