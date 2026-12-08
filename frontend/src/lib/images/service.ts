import type { LocalImageService } from "astro";
import sharpService, {
	type SharpImageServiceConfig,
} from "astro/assets/services/sharp";
import { withDisplayP3Profile } from "./avif-colour";

const colourManagedService: LocalImageService<SharpImageServiceConfig> = {
	...sharpService,
	async transform(input, transform, config, logger) {
		const tagged = withDisplayP3Profile(input);
		if (tagged === input)
			return sharpService.transform(input, transform, config, logger);
		try {
			const result = await sharpService.transform(
				tagged,
				transform,
				config,
				logger,
			);
			if (result.data !== tagged) return result;
		} catch {
			logger.warn(`Retrying "${transform.src}" without a colour profile.`);
		}
		return sharpService.transform(input, transform, config, logger);
	},
};

export default colourManagedService;
