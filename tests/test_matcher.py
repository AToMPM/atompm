'''This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
Copyright 2011 by the AToMPM team and licensed under the LGPL
See COPYING.lesser and README.md in the root of this project for full details'''

'''
    Tests of rule matching with NACs, and of running rules. No server or browser needed:
        python3 tests/test_matcher.py
'''

import copy, os, sys, unittest, uuid
from types import SimpleNamespace
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mt'))

from ptcal.pytcore.core.himesis import Himesis, HConstants as HC, \
    HimesisPreConditionPatternLHS, HimesisPreConditionPatternNAC, HimesisPostConditionPattern
from ptcal.motifcontext import MotifContext
from ptcal.pytcore.rules.arule import ARule
from ptcal.pytcore.rules.brule import BRule
from ptcal.pytcore.rules.bsrule import BSRule
from ptcal.pytcore.rules.crule import CRule
from ptcal.pytcore.rules.frule import FRule
from ptcal.pytcore.rules.lfrule import LFRule
from ptcal.pytcore.rules.lqsrule import LQSRule
from ptcal.pytcore.rules.lrule import LRule
from ptcal.pytcore.rules.lsrule import LSRule
from ptcal.pytcore.rules.srule import SRule
from ptcal.pytcore.rules.xfrule import XFRule, XFRule_r
from ptcal.pytcore.rules.xrule import XRule, XRule_r
from ptcal.pytcore.rules.xsrule import XSRule, XSRule_r
from ptcal.pytcore.tcore.matcher import Matcher
from ptcal.pytcore.tcore.messages import Match, Packet, Pivots
from ptcal.pytcore.tcore.rollbacker import Rollbacker


def fill(graph, nodes, edges):
    '''
        Adds nodes and edges to a graph.
        @param nodes: {label: type}
        @param edges: [(source label, target label)]
    '''
    graph[HC.GUID] = uuid.uuid4()
    index = {}
    for label, fulltype in nodes.items():
        index[label] = graph.add_node(fulltype, False)
        graph.vs[index[label]][HC.MT_LABEL] = label
        graph.vs[index[label]][HC.MT_SUBTYPE_MATCH] = False
        graph.vs[index[label]][HC.MT_SUBTYPES] = []
    graph.add_edges([(index[src], index[tgt]) for src, tgt in edges])
    return graph


def pattern(cls, nodes, edges=(), condition=lambda labels, graph: True):
    p = fill(cls(name=cls.__name__), nodes, edges)
    p[HC.MT_CONSTRAINT] = condition
    return p


def LHS(*args):
    return pattern(HimesisPreConditionPatternLHS, *args)


def NAC(*args):
    return pattern(HimesisPreConditionPatternNAC, *args)


def RHS(lhs, nodes=()):
    '''A post-condition that only keeps these nodes of the LHS.'''
    p = fill(HimesisPostConditionPattern('RHS'), dict(nodes), [])
    p.pre = lhs
    p.pre_labels = [node[HC.MT_LABEL] for node in lhs.vs]
    p[HC.MISSING_METAMODELS] = lambda: []
    p[HC.MT_ACTION] = lambda labels, graph: []
    return p


def set_pivot(pattern, label, direction, pivot):
    pattern.vs[pattern.get_node_with_label(label)][direction] = pivot
    return pattern


def ignore(deltas):
    pass


def reads(*names):
    '''A condition that looks up these labels, as getAttr() does, and holds.'''
    def condition(labels, graph):
        for name in names:
            graph.vs[labels[name]]
        return True
    return condition


def never(labels, graph):
    return False


class NACTest(unittest.TestCase):
    def count_matches(self, model, lhs, *nacs):
        lhs.addNACs(nacs)
        matcher = Matcher(lhs)
        packet = matcher.packet_in(Packet(fill(Himesis('model'), *model)))
        if matcher.exception:
            raise matcher.exception.inner_exception
        return len(packet.match_sets[lhs[HC.GUID]].matches) if matcher.is_success else 0

    def test_no_nac(self):
        self.assertEqual(1, self.count_matches(({'a': 'A'}, []), LHS({'0': 'A'})))

    def test_unbound_nac_present(self):
        model = ({'a': 'A', 'b': 'B'}, [])
        self.assertEqual(0, self.count_matches(
            model, LHS({'0': 'A'}), NAC({'1': 'B'}, [], reads('1'))))

    def test_unbound_nac_absent(self):
        self.assertEqual(1, self.count_matches(
            ({'a': 'A'}, []), LHS({'0': 'A'}), NAC({'1': 'B'}, [], reads('1'))))

    def test_unbound_nac_larger_than_lhs(self):
        model = ({'a': 'A', 'b': 'B', 'c': 'C'}, [('b', 'c')])
        self.assertEqual(0, self.count_matches(
            model, LHS({'0': 'A'}), NAC({'1': 'B', '2': 'C'}, [('1', '2')], reads('1', '2'))))

    def test_bound_nac_with_extra_node(self):
        model = ({'a': 'A', 'b': 'B'}, [('a', 'b')])
        self.assertEqual(0, self.count_matches(
            model, LHS({'0': 'A'}), NAC({'0': 'A', '1': 'B'}, [('0', '1')], reads('0', '1'))))

    def test_bound_nacs_are_independent(self):
        # Only b2 has a D, so exactly the match with b1 is valid, whichever NAC is checked first
        model = ({'a': 'A', 'b1': 'B', 'b2': 'B', 'c': 'C', 'd': 'D'}, [('a', 'c'), ('b2', 'd')])
        for swap in (False, True):
            with self.subTest(swap=swap):
                nacs = [NAC({'0': 'A', '2': 'C'}, [('0', '2')], never),
                        NAC({'1': 'B', '3': 'D'}, [('1', '3')])]
                if swap:
                    nacs.reverse()
                self.assertEqual(1, self.count_matches(model, LHS({'0': 'A', '1': 'B'}), *nacs))


class CopyTest(unittest.TestCase):
    def test_match_and_pivots(self):
        for cls in (Match, Pivots):
            for copier in (copy.copy, copy.deepcopy):
                with self.subTest(cls=cls.__name__, copier=copier.__name__):
                    original = cls()
                    original['0'] = 'guid'
                    if cls is Match:
                        original.local_pivots['p'] = 'guid'
                    else:
                        original.has_source_node_indices = True
                    cpy = copier(original)
                    self.assertIs(cls, type(cpy))
                    self.assertEqual(original, cpy)
                    self.assertEqual(vars(original), vars(cpy))
                    cpy['1'] = 'other'
                    self.assertNotIn('1', original)


class RuleTest(unittest.TestCase):
    def test_bsrule_counts_iterations_per_run(self):
        class Branch:
            exception = None

            def packet_in(self, packet):
                self.is_success = self.matches > 0
                if self.is_success:
                    self.matches -= 1
                    self.applied += 1
                return packet

        branch = Branch()
        rule = BSRule([branch], 5)
        for matches, expected in ((3, 3), (3, 3), (9, 5)):
            branch.matches, branch.applied = matches, 0
            rule.packet_in(None)
            self.assertEqual(expected, branch.applied)

    def test_deleting_a_pivot_element_removes_the_pivot(self):
        lhs = LHS({'0': 'A'})
        packet = Packet(fill(Himesis('model'), {'a': 'A', 'b': 'B'}, []))
        for node in packet.graph.vs:
            packet.global_pivots[node[HC.MT_LABEL]] = node[HC.GUID]

        rule = ARule(lhs, RHS(lhs), ignore)
        packet = rule.packet_in(packet)
        self.assertIsNone(rule.exception)
        self.assertTrue(rule.is_success)
        self.assertEqual(['b'], list(packet.global_pivots))

    def test_sequence_orders_rules_by_numeric_id(self):
        motif = '/Formalisms/__Transformations__/Transformation/MoTif'
        sequence = {'nodes': {id: {'$type': motif + '/ARule', 'rule': {'value': id}}
                              for id in ('10', '9', '100')}, 'edges': []}
        main = {'nodes': {'1': {'$type': motif + '/Sequence', 'ref': {'value': 'S'},
                                'name': {'value': ''}, 'alias': {'value': ''}}}, 'edges': []}
        ptcal = SimpleNamespace(
            username='user', _transfData={'T': main}, sendAndApplyDelta=None,
            _compiler=SimpleNamespace(compileRule=lambda _, name: {'lhs': name, 'rhs': None}))
        with mock.patch('ptcal.motifcontext.utils.fread', return_value=sequence), \
                mock.patch('ptcal.motifcontext.ARule', lambda lhs, rhs, send: lhs):
            rule = MotifContext('T', ptcal).rules['1']['rule']
        self.assertEqual(['9', '10', '100'], rule.rules)

    def test_exception_in_crule_is_passed_on(self):
        # The CRule does not follow the 'fail' link of the broken rule
        rule = crule(broken_rule(), end_after_fail='EndSuccess')
        rule.packet_in(Packet())
        self.assertEqual('broken rule', rule.exception)
        self.assertFalse(rule.is_success)

    def test_crule_in_crule(self):
        results = {'success': (True, None), 'fail': (False, None), 'error': (False, 'broken rule')}
        for depth in (1, 2):
            for name, (success, exception) in results.items():
                with self.subTest(depth=depth, result=name):
                    inner = SimpleNamespace(is_success=success, exception=exception)
                    inner.packet_in = mock.Mock(side_effect=lambda packet: packet)
                    rule = crule(inner, depth=depth)
                    for runs in (1, 2):
                        rule.packet_in(Packet())
                        self.assertEqual((success, exception), (rule.is_success, rule.exception))
                        self.assertEqual(runs, inner.packet_in.call_count)

    def test_schedule_error_in_crule(self):
        failing = SimpleNamespace(packet_in=lambda packet: packet, is_success=False, exception=None)
        for link, message in {'initial': 'Start state is not connected',
                              'fail': "step 'step' has no 'fail' link"}.items():
            for depth in (0, 1):
                with self.subTest(link=link, depth=depth):
                    rule = crule(failing, depth=depth, without=[link])
                    rule.packet_in(Packet())
                    self.assertIn(message, str(rule.exception))
                    self.assertFalse(rule.is_success)

    def test_crule_without_end_step(self):
        for success in (True, False):
            with self.subTest(success=success):
                inner = SimpleNamespace(packet_in=lambda packet: packet, is_success=success, exception=None)
                rule = crule(inner, without=['success', 'fail'])
                rule.packet_in(Packet())
                self.assertEqual((success, None), (rule.is_success, rule.exception))

    def test_exception_in_crule_stops_brule(self):
        rule = run(BRule([crule(broken_rule())]), {'b': 'B'})
        self.assertEqual('broken rule', rule.exception)
        self.assertFalse(rule.is_success)

    def test_crule_result_is_its_end_step(self):
        for success in (True, False):
            with self.subTest(success=success):
                rule = crule(SimpleNamespace(packet_in=lambda packet: packet, is_success=success, exception=None))
                rule.packet_in(Packet())
                self.assertIs(success, rule.is_success)

    def test_brule_tries_another_branch_after_failed_crule(self):
        failing = crule(SimpleNamespace(packet_in=lambda packet: packet, is_success=False, exception=None))
        self.assertFalse(run(BRule([failing]), {'b': 'B'}).is_success)
        lhs = LHS({'0': 'B'})
        rule = run(BRule([failing, ARule(lhs, RHS(lhs), ignore)]), {'b': 'B'})
        self.assertTrue(rule.is_success)


def crule(inner, end_after_fail='EndFail', depth=0, without=()):
    '''
        A CRule that runs one rule, and ends in EndSuccess or EndFail depending on its result.
        @param depth: How many other CRules the rule is nested in.
        @param without: Links to leave out of the schedule of the rule, as in schedule().
    '''
    def fread(path):
        level = int(path[-1])
        return schedule('CRule' if level < depth else 'ARule', end_after_fail, str(level + 1),
                        without if level == depth else ())
    ptcal = SimpleNamespace(
        username='user', _transfData={'0': fread('0')}, sendAndApplyDelta=None,
        _compiler=SimpleNamespace(compileRule=lambda _, name: {'lhs': None, 'rhs': None}))
    # also needed when the rule runs, since inner CRules are loaded then
    context = mock.patch.multiple('ptcal.motifcontext', ARule=lambda *args: inner)
    files = mock.patch('ptcal.motifcontext.utils.fread', fread)
    with context, files:
        rule = CRule(MotifContext('0', ptcal))
    packet_in = rule.packet_in
    def patched_packet_in(packet):
        with context, files:
            return packet_in(packet)
    rule.packet_in = patched_packet_in
    return rule


def schedule(step, end_after_fail, ref, without):
    '''A schedule with one step, named 'step'. Its links are 'initial', 'success' and 'fail'.'''
    motif = '/Formalisms/__Transformations__/Transformation/MoTif'
    types = {'0': 'Start', '1': step, '2': end_after_fail, '3': 'initial', '4': 'fail', '5': 'EndSuccess', '6': 'success'}
    return {'nodes': {id: {'$type': motif + '/' + type, 'rule': {'value': ''}, 'ref': {'value': ref},
                           'name': {'value': 'step'}, 'alias': {'value': ''}}
                      for id, type in types.items()},
            'edges': [{'src': src, 'dest': dest} for src, dest in ('03', '31', '14', '42', '16', '65')
                      if not {types[src], types[dest]} & set(without)]}


def run(rule, model):
    rule.packet_in(Packet(fill(Himesis('model'), model, [])))
    return rule


class FailingInnerRuleTest(unittest.TestCase):
    '''A loop goes on when its inner rule fails, and stops at an exception.'''

    def loops(self, wrap):
        '''Each kind of loop over three A's, with an inner rule that needs a B, and that inner rule.'''
        for kind in ('LRule', 'LQSRule', 'LFRule', 'LFRule nested', 'LSRule', 'LSRule nested'):
            lhs, inner = LHS({'0': 'A'}), LHS({'1': 'B'})
            inner_rule = wrap(ARule(inner, RHS(inner), ignore))
            inner_rule.packet_in = mock.Mock(side_effect=inner_rule.packet_in)
            outer_first = 'nested' not in kind
            yield kind, inner_rule, {
                'LRule': lambda: LRule(lhs, inner_rule, max_iterations=5),
                'LQSRule': lambda: LQSRule(lhs, inner_rule, max_iterations=5),
                'LFRule': lambda: LFRule(lhs, RHS(lhs), inner_rule, outer_first, ignore, max_iterations=5),
                'LSRule': lambda: LSRule(lhs, RHS(lhs), inner_rule, outer_first, ignore, max_iterations=5),
            }[kind.split()[0]]()

    def test_failure(self):
        for wrap in (lambda rule: rule, crule):
            for kind, inner_rule, rule in self.loops(wrap):
                with self.subTest(kind=kind, inner=type(inner_rule).__name__):
                    run(rule, {'a1': 'A', 'a2': 'A', 'a3': 'A'})
                    self.assertIsNone(rule.exception)
                    self.assertTrue(rule.is_success)
                    # the LQSRule finds the same match again, as nothing changes
                    self.assertEqual(5 if kind == 'LQSRule' else 3, inner_rule.packet_in.call_count)

    def test_exception(self):
        for wrap in (lambda _: broken_rule(), lambda _: crule(broken_rule())):
            for kind, inner_rule, rule in self.loops(wrap):
                with self.subTest(kind=kind, inner=type(inner_rule).__name__):
                    run(rule, {'a1': 'A', 'a2': 'A', 'a3': 'A'})
                    self.assertEqual('broken rule', rule.exception)
                    self.assertFalse(rule.is_success)
                    self.assertEqual(1, inner_rule.packet_in.call_count)


    def test_exception_in_later_iteration(self):
        for kind, inner_rule, rule in self.loops(lambda _: breaks_second_time()):
            with self.subTest(kind=kind):
                run(rule, {'a1': 'A', 'a2': 'A', 'a3': 'A'})
                self.assertEqual('broken rule', rule.exception)
                self.assertFalse(rule.is_success)
                self.assertEqual(2, inner_rule.packet_in.call_count)

    def test_exception_in_later_iteration_of_bsrule(self):
        rule = run(BSRule([breaks_second_time()], 5), {'a': 'A'})
        self.assertEqual('broken rule', rule.exception)
        self.assertFalse(rule.is_success)

    def test_exception_in_later_iteration_of_srule(self):
        lhs = LHS({'0': 'A'})
        rhs = RHS(lhs)
        rhs[HC.MT_ACTION] = mock.Mock(side_effect=[[], Exception('broken action')])
        rule = run(SRule(lhs, rhs, 5, ignore), {'a1': 'A', 'a2': 'A', 'a3': 'A'})
        self.assertIn('broken action', str(rule.exception))
        self.assertFalse(rule.is_success)


def breaks_second_time():
    rule = SimpleNamespace(is_success=True, exception=None, calls=0)
    def packet_in(packet):
        rule.calls += 1
        if rule.calls == 2:
            rule.is_success, rule.exception = False, 'broken rule'
        return packet
    rule.packet_in = packet_in
    return rule


def broken_rule():
    return SimpleNamespace(packet_in=lambda packet: packet, is_success=False, exception='broken rule')


class OverlappingMatchesTest(unittest.TestCase):
    '''Each A matches with the only B, which the first application deletes.'''

    def check(self, rule, model={'a1': 'A', 'a2': 'A', 'b': 'B', 'c': 'C'}, skipped=1):
        packet = rule.packet_in(Packet(fill(Himesis('model'), model, [])))
        self.assertIsNone(rule.exception)
        self.assertTrue(rule.is_success)
        self.assertEqual(skipped, packet.skipped_matches)
        self.assertNotIn('b', packet.graph.vs[HC.MT_LABEL])

    def test_frule(self):
        lhs = LHS({'0': 'A', '1': 'B'})
        self.check(FRule(lhs, RHS(lhs, {'0': 'A'}), sendAndApplyDeltaFunc=ignore))

    def test_frule_without_overlap(self):
        lhs = LHS({'0': 'B'})
        self.check(FRule(lhs, RHS(lhs), sendAndApplyDeltaFunc=ignore), {'b': 'B', 'b2': 'B'}, 0)

    def test_lrule(self):
        for pivot in (False, True):
            with self.subTest(pivot=pivot):
                query, lhs = LHS({'0': 'A', '1': 'B'}), LHS({'2': 'B'})
                if pivot:
                    set_pivot(query, '1', HC.MT_PIVOT_OUT, 'b')
                    set_pivot(lhs, '2', HC.MT_PIVOT_IN, 'b')
                self.check(LRule(query, ARule(lhs, RHS(lhs), ignore)))

    def test_lfrule(self):
        for outer_first in (False, True):
            with self.subTest(outer_first=outer_first):
                lhs, inner = LHS({'0': 'A', '1': 'B'}), LHS({'2': 'C'})
                inner_rule = ARule(inner, RHS(inner, {'2': 'C'}), ignore)
                self.check(LFRule(lhs, RHS(lhs, {'0': 'A'}), inner_rule, outer_first, ignore))

    def test_missing_element_is_reported(self):
        # The inner rule deletes an element of the match that is being applied
        lhs, inner = LHS({'0': 'A', '1': 'B'}), LHS({'2': 'B'})
        rule = LFRule(lhs, RHS(lhs, {'0': 'A'}), ARule(inner, RHS(inner), ignore), False, ignore)
        rule.packet_in(Packet(fill(Himesis('model'), {'a': 'A', 'b': 'B'}, [])))
        self.assertFalse(rule.is_success)
        self.assertIn('does not exist', str(rule.exception))


class RollbackTest(unittest.TestCase):
    RULES = (XRule, XRule_r, XFRule, XFRule_r, XSRule, XSRule_r)

    def rule(self, cls, action=None, **kwargs):
        '''A rule that deletes an A.'''
        lhs = LHS({'0': 'A'})
        rhs = RHS(lhs)
        if action:
            rhs[HC.MT_ACTION] = action
        return cls(lhs, rhs, sendAndApplyDeltaFunc=ignore, **kwargs)

    def packet(self, *labels):
        return Packet(fill(Himesis('model'), {label: label[0].upper() for label in labels}, []))

    def labels(self, packet):
        return packet.graph.vs[HC.MT_LABEL] if packet.graph.vcount() else []

    def test_rollbacker_restores_the_checkpoint(self):
        for max_iterations in (1, 5):
            with self.subTest(max_iterations=max_iterations):
                unit = Rollbacker(LHS({'0': 'A'}), max_iterations)
                packet = self.packet('a', 'b')
                self.assertIs(packet, unit.packet_in(packet))
                self.assertTrue(unit.is_success)
                packet.graph.delete_vertices([0])
                self.assertIs(packet, unit.next_in(packet))
                self.assertTrue(unit.is_success)
                self.assertEqual(['a', 'b'], self.labels(packet))

    def test_rollbacker_without_checkpoint(self):
        unit, packet = Rollbacker(LHS({'0': 'A'}), 5), self.packet('a')
        self.assertIs(packet, unit.next_in(packet))
        self.assertFalse(unit.is_success)
        self.assertIn('no checkpoints to restore', str(unit.exception))

    def test_rollbacker_reports_a_failed_checkpoint(self):
        unit, packet = Rollbacker(LHS({'0': 'A'})), Packet(None)
        self.assertIs(packet, unit.packet_in(packet))
        self.assertFalse(unit.is_success)
        self.assertIsNotNone(unit.exception)

    def test_rollbacker_can_be_interrupted(self):
        unit = Rollbacker(LHS({'0': 'A'}))
        with mock.patch.object(unit, 'establish', side_effect=KeyboardInterrupt), \
                self.assertRaises(KeyboardInterrupt):
            unit.packet_in(Packet())

    def test_discard(self):
        unit = Rollbacker(LHS({'0': 'A'}))
        unit.packet_in(self.packet('a'))
        unit.discard()
        self.assertEqual([], unit.checkpoints)
        self.assertRaises(Exception, unit.discard)

    def test_xrule_tries_each_match_on_the_original_model(self):
        for cls in (XRule, XRule_r):
            with self.subTest(cls=cls.__name__):
                rule, packet, left = self.rule(cls), self.packet('a1', 'a2', 'a3'), []
                packet = rule.packet_in(packet)
                while rule.is_success:
                    left.append(tuple(self.labels(packet)))
                    packet = rule.next_in(packet)
                self.assertEqual([('a1', 'a2'), ('a1', 'a3'), ('a2', 'a3')], sorted(left))
                self.assertIsNone(rule.exception)
                self.assertEqual(['a1', 'a2', 'a3'], self.labels(packet))
                self.assertEqual({}, packet.match_sets)

    def test_xrule_stops_at_its_maximum(self):
        rule, packet = self.rule(XRule, max_iterations=2), self.packet('a1', 'a2', 'a3')
        packet = rule.packet_in(packet)
        packet = rule.next_in(packet)
        self.assertTrue(rule.is_success)
        packet = rule.next_in(packet)
        self.assertFalse(rule.is_success)
        self.assertEqual(3, packet.graph.vcount())

    def test_repeating_rules_are_undone_as_a_whole(self):
        for cls in (XFRule, XFRule_r, XSRule, XSRule_r):
            with self.subTest(cls=cls.__name__):
                rule = self.rule(cls)
                packet = rule.packet_in(self.packet('a1', 'a2', 'b'))
                self.assertIsNone(rule.exception)
                self.assertTrue(rule.is_success)
                self.assertEqual(['b'], self.labels(packet))
                packet = rule.next_in(packet)
                self.assertIsNone(rule.exception)
                self.assertEqual(['a1', 'a2', 'b'], self.labels(packet))

    def test_failure_keeps_the_match_sets_of_other_rules(self):
        for cls in self.RULES:
            with self.subTest(cls=cls.__name__):
                rule, packet = self.rule(cls), self.packet('b')
                packet.match_sets['other'] = others = object()
                self.assertIs(packet, rule.packet_in(packet))
                self.assertIsNone(rule.exception)
                self.assertFalse(rule.is_success)
                self.assertEqual({'other': others}, packet.match_sets)

    def test_exception_undoes_the_rule(self):
        for cls in self.RULES:
            applied_first = 0 if cls in (XRule, XRule_r) else 1
            with self.subTest(cls=cls.__name__):
                action = mock.Mock(side_effect=[[]] * applied_first + [Exception('broken action')])
                rule = self.rule(cls, action)
                packet = rule.packet_in(self.packet('a1', 'a2'))
                self.assertIn('broken action', str(rule.exception))
                self.assertFalse(rule.is_success)
                self.assertEqual(['a1', 'a2'], self.labels(packet))

    def test_exception_in_rematch_undoes_the_rule(self):
        for cls in (XSRule, XSRule_r):
            with self.subTest(cls=cls.__name__):
                rule = self.rule(cls)
                rule.M.condition[HC.MT_CONSTRAINT] = mock.Mock(side_effect=[True, Exception('broken condition')])
                packet = rule.packet_in(self.packet('a1', 'a2'))
                self.assertIn('broken condition', str(rule.exception))
                self.assertFalse(rule.is_success)
                self.assertEqual(['a1', 'a2'], self.labels(packet))

    def test_unresolved_conflict_undoes_the_rule(self):
        for cls in (XRule_r, XFRule_r, XSRule_r):
            with self.subTest(cls=cls.__name__):
                rule = self.rule(cls)
                conflict = mock.Mock()
                conflict.matches = [mock.Mock(is_dirty=lambda packet: True)]
                packet = self.packet('a1', 'a2')
                packet.match_sets['other'] = conflict
                packet = rule.packet_in(packet)
                self.assertIsNotNone(rule.exception)
                self.assertFalse(rule.is_success)
                self.assertEqual(['a1', 'a2'], self.labels(packet))


if __name__ == '__main__':
    unittest.main()
