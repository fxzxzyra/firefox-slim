// This is a workaround for bug 465088, that the qcms assembly doesn't
// quite match the non-assembly output.

var qcms_has_assembly = /(i[3456]86|x86_64|amd64|i86)/.test(navigator.platform);
