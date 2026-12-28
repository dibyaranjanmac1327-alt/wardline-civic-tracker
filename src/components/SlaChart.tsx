import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js'
import { Bar } from 'react-chartjs-2'
import { getSlaSnapshot } from '../lib/routing'
import { cssVar, useTheme } from '../lib/theme'
import type { Issue } from '../lib/types'

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend)

export function DepartmentLoadChart({ issues }: { issues: Issue[] }) {
  const { theme } = useTheme()
  void theme

  const byDept = new Map<string, { issues: number; reports: number; overdue: number }>()
  for (const iss of issues) {
    if (iss.status === 'closed') continue
    const prev = byDept.get(iss.department) ?? { issues: 0, reports: 0, overdue: 0 }
    prev.issues += 1
    prev.reports += iss.reportIds.length
    if (getSlaSnapshot(iss).state === 'overdue') prev.overdue += 1
    byDept.set(iss.department, prev)
  }

  const labels = Array.from(byDept.keys())
  const brand = cssVar('--brand')
  const soft = cssVar('--accent')
  const critical = cssVar('--status-critical')
  const ink2 = cssVar('--ink-2')
  const line = cssVar('--line')

  return (
    <div className="h-64 w-full">
      <Bar
        data={{
          labels: labels.map((l) => l.replace(' & ', '\n& ')),
          datasets: [
            {
              label: 'Raw reports',
              data: labels.map((l) => byDept.get(l)!.reports),
              backgroundColor: soft,
              borderRadius: 6,
            },
            {
              label: 'Grouped issues',
              data: labels.map((l) => byDept.get(l)!.issues),
              backgroundColor: brand,
              borderRadius: 6,
            },
            {
              label: 'Overdue SLA',
              data: labels.map((l) => byDept.get(l)!.overdue),
              backgroundColor: critical,
              borderRadius: 6,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'top',
              align: 'end',
              labels: { color: ink2, boxWidth: 10, font: { size: 11 } },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: ink2, font: { size: 10 } },
            },
            y: {
              beginAtZero: true,
              ticks: { stepSize: 1, color: ink2, font: { size: 11 } },
              grid: { color: line },
            },
          },
        }}
      />
    </div>
  )
}
