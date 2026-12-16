import { accessSync, type FSWatcher, lstatSync, watch } from "node:fs";
import { dirname, resolve } from "node:path";
import { CACHE_WARMING_MINIMUM_EXPECTED_SAVINGS } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

function result(text: string) {
	return { content: [{ type: "text" as const, text }], details: undefined };
}

export default function (pi: ExtensionAPI) {
	const watchers = new Map<string, FSWatcher>();

	pi.registerTool({
		name: "watchPath",
		label: "Watch path",
		description:
			"Watch a local path and return immediately. Sends a single message when the path exists, immediately if it already exists. The message wakes you even after you end your turn. Relative paths resolve against the working directory.",
		promptGuidelines: [
			"For long-running tasks, use tmux to run the command, have it write a completion marker, and use watchPath instead of sleeping or polling in bash.",
		],
		parameters: Type.Object({ path: Type.String({ minLength: 1 }) }),

		async execute(_id, params, _signal, _onUpdate, ctx) {
			const path = resolve(ctx.cwd, params.path);
			if (watchers.has(path)) return result("Already watching.");

			const parent = dirname(path);
			const watcher = watch(parent, () => check(false));
			watchers.set(path, watcher);
			watcher.on("error", fail);

			function finish(content?: string) {
				if (watchers.get(path) !== watcher) return;
				watchers.delete(path);
				watcher.close();
				if (content) pi.sendMessage({ customType: "watch-path", content, display: true }, { triggerTurn: true });
			}

			function fail(error: unknown) {
				finish(`Watch failed for ${JSON.stringify(path)}: ${error}`);
			}

			function check(initial: boolean) {
				try {
					if (!lstatSync(path, { throwIfNoEntry: false })) {
						// A missing parent also looks like a missing target.
						accessSync(parent);
						return false;
					}
				} catch (error) {
					if (!initial) return fail(error);
					finish();
					throw error;
				}
				finish(`Path exists: ${JSON.stringify(path)}`);
				return true;
			}

			return result(check(true) ? "Notified." : "Watching.");
		},
	});

	pi.on("cache_warming_decision", (event, ctx) => {
		if (!watchers.size || !ctx.isIdle() || event.action === "warm") return;

		// A watch triggers another turn, so use Pi's active-run continuation probability of 1.
		if (event.missCost - event.warmCost >= CACHE_WARMING_MINIMUM_EXPECTED_SAVINGS) {
			return { action: "warm" };
		}
	});

	pi.on("session_shutdown", () => {
		for (const watcher of watchers.values()) watcher.close();
		watchers.clear();
	});
}
