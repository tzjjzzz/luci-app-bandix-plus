import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const root = new URL('../luci-app-bandix-plus/', import.meta.url);
const source = readFileSync(new URL('htdocs/luci-static/resources/view/bandix_plus/settings.js', root), 'utf8');
function settings(monitored = ['br-lan', 'guest']) {
    const options = new Map();
    const form = { Map: class {
        section() { return { option: (type, name) => {
            const option = { default: null, value() {}, depends() {}, map: this };
            options.set(name, option);
            return option;
        } }; }
        lookupOption() { return [{ formvalue: () => monitored }]; }
        render() { return options; }
    } };
    const view = runInNewContext(`(function () { ${source}\n})()`, {
        view: { extend: x => x }, form, widgets: {},
        rpc: { declare: () => async () => ({}) },
        uci: { get: () => ({}) }, _: x => x
    });
    view.render();
    return options;
}

test('new collection and offload options default to opt-in', () => {
    const options = settings();
    assert.equal(options.get('auto_no_offload').default, '0');
    assert.equal(options.get('conntrack_interval').default, '2');
    assert.equal(options.get('conntrack_iface').default, null);
});
test('conntrack source must belong to monitored interfaces', () => {
    const option = settings().get('conntrack_iface');
    assert.equal(option.validate('general', ['br-lan']), true);
    assert.equal(option.validate('general', []), true);
    assert.notEqual(option.validate('general', ['wan']), true);
});
test('single monitored interface is accepted', () => {
    const option = settings('br-lan').get('conntrack_iface');
    assert.equal(option.validate('general', 'br-lan'), true);
});
test('collection status RPC is registered, dispatched and allowed', () => {
    const rpc = readFileSync(new URL('root/usr/libexec/rpcd/luci.bandix_plus', root), 'utf8');
    assert.match(rpc, /json_add_object "getCollectionStatus"/);
    assert.match(rpc, /getCollectionStatus\) bplus_get "\$BASE\/api\/collection_status"/);
    const acl = JSON.parse(readFileSync(new URL('root/usr/share/rpcd/acl.d/luci-app-bandix-plus.json', root), 'utf8'));
    assert.ok(acl['luci-app-bandix-plus'].read.ubus['luci.bandix_plus'].includes('getCollectionStatus'));
});
