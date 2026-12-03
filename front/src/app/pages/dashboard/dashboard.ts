import {
  Component,
  DOCUMENT,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { MenuTabsBar } from '../../shared/menu-tabs-bar/menu-tabs-bar';

interface ChartInstance {
  destroy(): void;
}

type ChartConstructor = new (
  ctx: HTMLCanvasElement,
  config: Record<string, unknown>,
) => ChartInstance;

@Component({
  selector: 'app-dashboard',
  imports: [MenuTabsBar],
  templateUrl: './dashboard.html',
})
export class Dashboard implements OnDestroy {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly visitSaleCanvas = viewChild<ElementRef<HTMLCanvasElement>>('visitSaleChart');
  private readonly trafficCanvas = viewChild<ElementRef<HTMLCanvasElement>>('trafficChart');

  private charts: ChartInstance[] = [];

  constructor() {
    afterNextRender(() => {
      if (!isPlatformBrowser(this.platformId)) {
        return;
      }
      this.initCharts();
    });
  }

  ngOnDestroy(): void {
    for (const chart of this.charts) {
      chart.destroy();
    }
    this.charts = [];
  }

  private initCharts(): void {
    const ChartCtor = (this.document.defaultView as unknown as Record<string, unknown> | null)?.[
      'Chart'
    ] as ChartConstructor | undefined;
    if (!ChartCtor) {
      return;
    }

    const visitCanvas = this.visitSaleCanvas()?.nativeElement;
    if (visitCanvas) {
      const ctx = visitCanvas.getContext('2d');
      if (ctx) {
        const violet = ctx.createLinearGradient(0, 0, 0, 181);
        violet.addColorStop(0, 'rgba(218, 140, 255, 1)');
        violet.addColorStop(1, 'rgba(154, 85, 255, 1)');

        const blue = ctx.createLinearGradient(0, 0, 0, 360);
        blue.addColorStop(0, 'rgba(54, 215, 232, 1)');
        blue.addColorStop(1, 'rgba(177, 148, 250, 1)');

        const red = ctx.createLinearGradient(0, 0, 0, 300);
        red.addColorStop(0, 'rgba(255, 191, 150, 1)');
        red.addColorStop(1, 'rgba(254, 112, 150, 1)');

        const legendColors = [
          'rgba(218, 140, 255, 1)',
          'rgba(255, 191, 150, 1)',
          'rgba(54, 215, 232, 1)',
        ];

        this.charts.push(
          new ChartCtor(visitCanvas, {
            type: 'bar',
            data: {
              labels: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG'],
              datasets: [
                {
                  label: 'CHN',
                  borderColor: violet,
                  backgroundColor: violet,
                  hoverBackgroundColor: violet,
                  borderWidth: 1,
                  data: [20, 40, 15, 35, 25, 50, 30, 20],
                  barPercentage: 0.5,
                  categoryPercentage: 0.5,
                },
                {
                  label: 'USA',
                  borderColor: red,
                  backgroundColor: red,
                  hoverBackgroundColor: red,
                  borderWidth: 1,
                  data: [40, 30, 20, 10, 50, 15, 35, 40],
                  barPercentage: 0.5,
                  categoryPercentage: 0.5,
                },
                {
                  label: 'UK',
                  borderColor: blue,
                  backgroundColor: blue,
                  hoverBackgroundColor: blue,
                  borderWidth: 1,
                  data: [70, 10, 30, 40, 25, 50, 15, 30],
                  barPercentage: 0.5,
                  categoryPercentage: 0.5,
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: true,
              scales: {
                y: {
                  display: false,
                  grid: { display: true, drawOnChartArea: true, drawTicks: false },
                },
                x: {
                  display: true,
                  grid: { display: false },
                  ticks: { color: '#8c98a4' },
                },
              },
              plugins: { legend: { display: false } },
            },
            plugins: [
              {
                afterDatasetUpdate: (chart: {
                  data: { datasets: Array<{ label: string }> };
                }) => {
                  const legendEl = this.document.getElementById('visit-sale-chart-legend');
                  if (!legendEl) {
                    return;
                  }
                  legendEl.replaceChildren();
                  const ul = this.document.createElement('ul');
                  chart.data.datasets.forEach((ds, index) => {
                    const li = this.document.createElement('li');
                    const span = this.document.createElement('span');
                    span.style.backgroundColor = legendColors[index] ?? 'rgba(154, 85, 255, 1)';
                    li.appendChild(span);
                    li.append(ds.label);
                    ul.appendChild(li);
                  });
                  legendEl.appendChild(ul);
                },
              },
            ],
          }),
        );
      }
    }

    const trafficEl = this.trafficCanvas()?.nativeElement;
    if (trafficEl) {
      const ctx = trafficEl.getContext('2d');
      if (ctx) {
        const blue = ctx.createLinearGradient(0, 0, 0, 181);
        blue.addColorStop(0, 'rgba(54, 215, 232, 1)');
        blue.addColorStop(1, 'rgba(177, 148, 250, 1)');

        const green = ctx.createLinearGradient(0, 0, 0, 300);
        green.addColorStop(0, 'rgba(6, 185, 157, 1)');
        green.addColorStop(1, 'rgba(132, 217, 210, 1)');

        const red = ctx.createLinearGradient(0, 0, 0, 50);
        red.addColorStop(0, 'rgba(255, 191, 150, 1)');
        red.addColorStop(1, 'rgba(254, 112, 150, 1)');

        const legendColors = [
          'rgba(54, 215, 232, 1)',
          'rgba(6, 185, 157, 1)',
          'rgba(254, 112, 150, 1)',
        ];

        this.charts.push(
          new ChartCtor(trafficEl, {
            type: 'doughnut',
            data: {
              labels: ['Search Engines 30%', 'Direct Click 30%', 'Bookmarks Click 40%'],
              datasets: [
                {
                  data: [30, 30, 40],
                  backgroundColor: [blue, green, red],
                  hoverBackgroundColor: [blue, green, red],
                  borderColor: [blue, green, red],
                },
              ],
            },
            options: {
              cutout: 50,
              responsive: true,
              maintainAspectRatio: true,
              plugins: { legend: { display: false } },
            },
            plugins: [
              {
                afterDatasetUpdate: (chart: {
                  data: { labels: string[]; datasets: Array<{ data: number[] }> };
                }) => {
                  const legendEl = this.document.getElementById('traffic-chart-legend');
                  if (!legendEl) {
                    return;
                  }
                  legendEl.replaceChildren();
                  const ul = this.document.createElement('ul');
                  chart.data.datasets[0].data.forEach((_, index) => {
                    const li = this.document.createElement('li');
                    const span = this.document.createElement('span');
                    span.style.backgroundColor = legendColors[index] ?? 'rgba(54, 215, 232, 1)';
                    li.appendChild(span);
                    li.append(chart.data.labels[index] ?? '');
                    ul.appendChild(li);
                  });
                  legendEl.appendChild(ul);
                },
              },
            ],
          }),
        );
      }
    }
  }
}
