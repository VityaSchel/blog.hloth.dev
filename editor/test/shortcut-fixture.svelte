<script lang="ts">
	import Shortcut from "../src/ui/primitives/Shortcut.svelte";
	import Trigger from "../src/ui/primitives/Trigger.svelte";
</script>

<div id="bold-mac"><Shortcut command="mark.bold" platform="mac" /></div>
<div id="bold-other"><Shortcut command="mark.bold" platform="other" /></div>
<div id="strike"><Shortcut command="mark.strikethrough" platform="mac" /></div>
<div id="redo-primary">
	<Shortcut command="history.redo" platform="other" />
</div>
<div id="redo-all">
	<Shortcut command="history.redo" platform="other" all />
</div>
<div id="hint"><Shortcut keys="Escape" platform="mac" /></div>
<div id="arrows"><Shortcut keys="↑↓" platform="mac" /></div>
<div id="missing"><Shortcut command="no.such.command" /></div>
<div id="other-scope"><Shortcut command="mark.bold" scope="blocks" /></div>
<div id="trigger-heading"><Trigger text="## " /></div>
<div id="trigger-fence"><Trigger text="```" /></div>
