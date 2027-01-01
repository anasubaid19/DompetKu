import { type Box, type ExpenseGroup, shadeColor, treemapLayout } from "@/lib/expense-breakdown"
import { categoryChartColor } from "@/lib/finance-options"

// Drawn at 16:10, so the split direction follows the box the reader sees.
const FRAME: Box = { x: 0, y: 0, width: 160, height: 100 }

function position(box: Box) {
  return {
    left: `${box.x / 1.6}%`,
    top: `${box.y}%`,
    width: `${box.width / 1.6}%`,
    height: `${box.height}%`,
  }
}

/** Visual only: the list under it carries the same names and amounts. */
export function ExpenseTreemap({ groups }: { groups: ExpenseGroup[] }) {
  const boxes = treemapLayout(
    groups.map((group) => group.value),
    FRAME,
  )

  return (
    <div aria-hidden className="relative aspect-[16/10] w-full overflow-hidden rounded-xl">
      {groups.map((group, groupIndex) => {
        const box = boxes[groupIndex]
        const color = categoryChartColor(group.category?.color)
        const parts = group.children.length > 0 ? group.children : [group]
        const partBoxes = treemapLayout(
          parts.map((part) => part.value),
          box,
        )
        return (
          <div key={group.key}>
            {parts.map((part, index) => (
              <div
                className="absolute"
                key={part.key}
                style={{ ...position(partBoxes[index]), backgroundColor: shadeColor(color, index) }}
              />
            ))}
            {box.width >= 36 && box.height >= 18 && (
              <div className="absolute p-1" style={position(box)}>
                <span className="inline-block max-w-full truncate rounded-md bg-card px-1.5 py-0.5 align-top text-xs font-medium text-card-foreground">
                  {group.name}
                </span>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
