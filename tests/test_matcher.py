'''This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
Copyright 2011 by the AToMPM team and licensed under the LGPL
See COPYING.lesser and README.md in the root of this project for full details'''

'''
    Tests of rule matching with NACs. No server or browser needed:
        python3 tests/test_matcher.py
'''

import copy, os, sys, unittest, uuid

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mt'))

from ptcal.pytcore.core.himesis import Himesis, HConstants as HC, \
    HimesisPreConditionPatternLHS, HimesisPreConditionPatternNAC
from ptcal.pytcore.tcore.matcher import Matcher
from ptcal.pytcore.tcore.messages import Match, Packet, Pivots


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


if __name__ == '__main__':
    unittest.main()
