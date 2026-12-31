import { Maximize, Minimize, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { workspaceHeaders } from "../../api/repository";
import type { Target } from "../../features/search/search-index";
import { codeOnly } from "../../symbols";
import { useSymbols } from "./Symbols";
import { useSyntax } from "./useSyntax";

const height = 22;
function Lines({
	text,
	target,
	hash,
}: {
	hash: string;
	text: string;
	target: Target;
}) {
	const lines = useMemo(() => text.split(/\r?\n/), [text]);
	const syntax = useSyntax(target.path, hash, text.length);
	const code = useMemo(
		() => (syntax ? [] : codeOnly(text, target.path, true).split(/\r?\n/)),
		[text, target.path, syntax],
	);
	const { render, panel } = useSymbols(target.path);
	const ref = useRef<HTMLDivElement>(null);
	const [start, setStart] = useState(0);
	useLayoutEffect(() => {
		const box = ref.current;
		if (!box) return;
		box.scrollTop = Math.max(
			0,
			(target.line - 1) * height - box.clientHeight / 3,
		);
		setStart(Math.max(0, Math.floor(box.scrollTop / height) - 8));
		box.focus({ preventScroll: true });
	}, [target]);
	return (
		<>
			{panel}
			<section
				className="lines"
				data-engine={syntax ? "tree" : "lexical"}
				ref={ref}
				tabIndex={-1}
				aria-label="Source lines"
				onScroll={(e) =>
					setStart(
						Math.max(0, Math.floor(e.currentTarget.scrollTop / height) - 8),
					)
				}
			>
				<div
					style={{
						height: lines.length * height,
						paddingTop: start * height,
						minWidth: "max-content",
					}}
				>
					{lines
						.slice(start, start + Math.ceil(window.innerHeight / height) + 20)
						.map((value, index) => {
							const n = start + index + 1;
							return (
								<div
									key={n}
									className={
										n >= target.line && n <= target.endLine ? "marked" : ""
									}
								>
									<span>{n}</span>
									{render(
										n,
										value,
										code[n - 1],
										syntax ? (syntax[n - 1] ?? []) : undefined,
									)}
								</div>
							);
						})}
				</div>
			</section>
		</>
	);
}
export function Drawer({
	target,
	hash,
	close,
}: {
	target: Target;
	hash: string;
	close: () => void;
}) {
	const [full, expand] = useState(false);
	const [text, show] = useState<string>();
	const [error, fail] = useState("");
	const { path, line, endLine } = target;
	useEffect(() => {
		const ctrl = new AbortController();
		fetch(`/api/source?${new URLSearchParams({ path, hash })}`, {
			headers: { ...workspaceHeaders(), "x-explorer": "source" },
			signal: ctrl.signal,
		})
			.then(async (r) => {
				if (!r.ok) throw Error();
				const data = await r.json();
				if (!ctrl.signal.aborted) show(data.source);
			})
			.catch(() => {
				if (!ctrl.signal.aborted)
					fail(
						"Source changed or unavailable. Refresh the index to try again.",
					);
			});
		return () => ctrl.abort();
	}, [path, hash]);
	return (
		<div className={`drawer${full ? " full" : ""}`}>
			<div className="sourcebar">
				<b title={path}>{path}</b>
				<small>
					L{line}
					{endLine > line ? `–${endLine}` : ""}
				</small>
				<button
					type="button"
					title={full ? "Restore source" : "Expand source"}
					onClick={() => expand(!full)}
				>
					{full ? <Minimize size={16} /> : <Maximize size={16} />}
				</button>
				<button type="button" title="Close source" onClick={close}>
					<X size={17} />
				</button>
			</div>
			{text === undefined ? (
				<p>{error || "Loading source…"}</p>
			) : (
				<Lines hash={hash} text={text} target={target} />
			)}
		</div>
	);
}
