import {makeStudio} from '../server/studio-service.mjs';
import {activeCloud} from '../server/unicloud.mjs';
export default makeStudio(activeCloud()??{});
