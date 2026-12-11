// Bukas/sarado ang Help panel — pinagsasaluhan ng (?) button sa header at ng HelpCenter
import { ref } from "vue";

export const helpOpen = ref(false);
export const toggleHelp = () => { helpOpen.value = !helpOpen.value; };
