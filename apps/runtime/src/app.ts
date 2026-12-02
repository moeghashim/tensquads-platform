// Cordis application bootstrap for the tensquads Node runtime.
import { Context } from "cordis";
import type { RuntimeConfig } from "./config.js";
import { type CountsService, countsPlugin } from "./plugins/counts/index.js";
import { type DurableService, durablePlugin } from "./plugins/durable/index.js";
import { type MachuService, machuPlugin } from "./plugins/machu.js";
import { type OwnerService, ownerPlugin } from "./plugins/owner.js";
import { type PanelService, panelPlugin } from "./plugins/panel.js";
import { type PetraService, petraPlugin } from "./plugins/petra.js";
import { type RecordsService, recordsPlugin } from "./plugins/records.js";

export interface RuntimeApp {
	readonly ctx: Context;
	readonly counts: CountsService;
	readonly durable: DurableService;
	readonly panel: PanelService;
	readonly records: RecordsService;
	readonly machu: MachuService;
	readonly petra: PetraService;
	readonly owner: OwnerService;
	stop(): Promise<void>;
}

export async function startRuntime(config: RuntimeConfig): Promise<RuntimeApp> {
	const ctx = new Context();
	let stopped = false;

	try {
		await ctx.use(countsPlugin, config.counts ?? {});
		await ctx.counts.ready();
		await ctx.use(durablePlugin, {
			dataDir: config.dataDir,
			...config.durable,
		});
		await ctx.use(recordsPlugin, config.records ?? {});
		await ctx.use(panelPlugin, config.panel ?? {});
		await ctx.use(machuPlugin, config.machu ?? {});
		await ctx.use(petraPlugin, config.petra ?? {});
		await ctx.use(ownerPlugin, config.owner ?? {});
	} catch (error) {
		await ctx.fiber.dispose();
		throw error;
	}

	const counts = ctx.counts;
	const durable = ctx.durable;
	const panel = ctx.panel;
	const records = ctx.records;
	const machu = ctx.machu;
	const petra = ctx.petra;
	const owner = ctx.owner;

	return {
		ctx,
		counts,
		durable,
		panel,
		records,
		machu,
		petra,
		owner,
		async stop(): Promise<void> {
			if (stopped) {
				return;
			}
			stopped = true;
			await ctx.fiber.dispose();
		},
	};
}
