import { formatValue } from "./format.js"
import "./chart.css"
export interface Point { value: number }
export const label = (point: Point) => formatValue(point.value)
