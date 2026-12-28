import type { OrderViewRules } from './orderArchive';
import type { ListOrder } from './orderListModel';
import { potrivesteTip, statusuriRand, tipologiiFiltru } from './comercial';

export const normalizeRules = (rules?: OrderViewRules | null) => {
    const { tip, status } = tipologiiFiltru(rules?.tipologie_is, rules?.status_is);
    return {
        tipologie_is: tip as string[],
        status_is: status,
        status_not: rules?.status_not || [],
        priority_is: rules?.priority_is || [],
        agent_is: rules?.agent_is || [],
        logistics_is: rules?.logistics_is || [],
        tags_has: rules?.tags_has || [],
        type_is: rules?.type_is || '',
        date_mode: rules?.date_mode || '',
        only_mine: rules?.only_mine || false,
        scheduled_is: rules?.scheduled_is || '',
        deadline_type_is: rules?.deadline_type_is || [],
        custom_interval: rules?.custom_interval || { start: null, end: null },
        archive_only: rules?.archive_only === true
    };
};

export const applyRules = (cmd: ListOrder, rules?: OrderViewRules | null, currentUser?: { id?: string } | null) => {
    if (!rules) return true;
    const r = normalizeRules(rules);

    // 1. Tipologie și status
    const statusuri = statusuriRand(cmd);
    if (!potrivesteTip(cmd, r.tipologie_is, r.status_is)) return false;
    if (r.status_not.length > 0 && r.status_not.some(s => statusuri.includes(s))) return false;
    
    // 2. Priority Check
    if (r.priority_is.length > 0 && !r.priority_is.includes(cmd.prioritate)) return false;
    
    // 3. Agent Check
    // Handle both expanded object (ID inside) or direct ID string
    const cmdAgentId = typeof cmd.agent_vanzari_ref === 'object' ? cmd.agent_vanzari_ref?.id : cmd.agent_vanzari_ref;
    if (r.agent_is.length > 0 && (!cmdAgentId || !r.agent_is.includes(cmdAgentId))) return false;

    // 4. Logistics Check
    if (r.logistics_is.length > 0) {
        let cmdLog = 'nedefinit';
        if (cmd.montaj) cmdLog = 'montaj';
        else if (cmd.livrare_curier) cmdLog = 'curier';
        else if (cmd.info_livrare === 'RIDICARE') cmdLog = 'ridicare';
        else if (cmd.info_livrare) cmdLog = 'livrare';
        
        if (!r.logistics_is.includes(cmdLog)) return false;
    }

    // 5. Scheduling (In Production)
    if (r.scheduled_is) {
        if (r.scheduled_is === 'yes' && !cmd.in_productie) return false;
        if (r.scheduled_is === 'no' && cmd.in_productie) return false;
    }

    // 6. Deadline Type
    if (r.deadline_type_is.length > 0) {
        const dt = cmd.tip_deadline || 'fix';
        if (!r.deadline_type_is.includes(dt)) return false;
    }

    // 7. Tags Check
    if (r.tags_has.length > 0) {
        const cmdTags = [...(cmd.tags_utilaje || []), ...(cmd.tags_persoane || [])];
        if (!r.tags_has.some((t: string) => cmdTags.includes(t))) return false;
    }

    // 8. Type (Ferma/Cotatie)
    if (r.type_is) {
        if (r.type_is === 'ferma' && !cmd.este_ferma) return false;
        if (r.type_is === 'cotatie' && (cmd.este_ferma || cmd.status !== 'cotatie')) return false;
    }

    // 9. Ownership
    if (r.only_mine && currentUser) {
        // Check if I am the agent or the agent linked to my user account
        const isDirectAgent = cmdAgentId === currentUser.id;
        const isLinkedAgent = cmd.expand?.agent_vanzari_ref?.user_account === currentUser.id;
        if (!isDirectAgent && !isLinkedAgent) return false;
    }

    // 10. Date Logic
    if (r.date_mode) {
        const deadlineStr = cmd.termen_limita ? cmd.termen_limita.split('T')[0] : null;
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (!deadlineStr) return r.date_mode === 'all' || !r.date_mode;

        const deadlineDate = new Date(deadlineStr);
        deadlineDate.setHours(0, 0, 0, 0);

        if (r.date_mode === 'today') {
            if (deadlineDate.getTime() !== today.getTime()) return false;
        } else if (r.date_mode === 'late') {
            if (deadlineDate >= today) return false;
        } else if (r.date_mode === 'week') {
            const day = today.getDay();
            const diff = today.getDate() - day + (day === 0 ? -6 : 1); // Monday
            const monday = new Date(new Date().setDate(diff));
            monday.setHours(0, 0, 0, 0);
            const sunday = new Date(new Date().setDate(diff + 6));
            sunday.setHours(23, 59, 59, 999);
            if (deadlineDate < monday || deadlineDate > sunday) return false;
        } else if (r.date_mode === 'month') {
            const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
            const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
            if (deadlineDate < firstDay || deadlineDate > lastDay) return false;
        } else if (r.date_mode === 'interval' && r.custom_interval?.start && r.custom_interval?.end) {
            const start = new Date(r.custom_interval.start);
            const end = new Date(r.custom_interval.end);
            if (deadlineDate < start || deadlineDate > end) return false;
        }
    }

    return true;
};
