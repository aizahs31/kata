"""Builds supabase/seed/blue_belt_N.sql: the Blue belt questions with stdin/stdout block code and 10 tests each.

Statements and constraints come from LeetCode's public GraphQL API (cached in .cache/). The first tests are
LeetCode's own example test cases; the rest are edge cases and larger random inputs. Expected outputs come from
running the Python reference (Python prefix + reference solution + Python suffix), so the Python block code is
tested by construction. With --check, the C++ and Java block code (starter stubs) is also compiled and run on
every input, so their input parsing and printing is checked to not crash.

    python3 supabase/seed/blue_belt.py [--check] [--javac /path/to/javac]
"""

import html
import json
import os
import random
import re
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, ".cache")
BELT = "Blue"
TOTAL = 10
PART_BYTES = 120_000

# ---------------------------------------------------------------- input format helpers


def arr(a):
    return f"{len(a)}\n{' '.join(map(str, a))}\n"


def line(x):
    return f"{x}\n"


# ---------------------------------------------------------------- shared block code

PY_IO = "import sys\n\ndata = sys.stdin.read().split()\npos = 0\n\n\ndef read_int():\n    global pos\n    pos += 1\n    return int(data[pos - 1])\n\n\ndef read_list():\n    return [read_int() for _ in range(read_int())]\n\n\n"

PY_LL = """class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def build(vals):
    head = None
    for v in reversed(vals):
        head = ListNode(v, head)
    return head


def print_list(head):
    out = []
    while head:
        out.append(str(head.val))
        head = head.next
    print(" ".join(out))


"""

CPP_HEAD = """#include <algorithm>
#include <climits>
#include <deque>
#include <iostream>
#include <map>
#include <set>
#include <stack>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>
using namespace std;

vector<int> readVec() {
    int n;
    cin >> n;
    vector<int> v(n);
    for (int& x : v) cin >> x;
    return v;
}

void printVec(const vector<int>& v) {
    for (size_t i = 0; i < v.size(); i++) cout << (i ? " " : "") << v[i];
    cout << "\\n";
}

"""

CPP_LL = """struct ListNode {
    int val;
    ListNode* next;
    ListNode(int x) : val(x), next(nullptr) {}
};

ListNode* build(const vector<int>& v) {
    ListNode dummy(0);
    ListNode* tail = &dummy;
    for (int x : v) tail = tail->next = new ListNode(x);
    return dummy.next;
}

void printList(ListNode* head) {
    for (bool first = true; head; head = head->next, first = false) cout << (first ? "" : " ") << head->val;
    cout << "\\n";
}

"""

JAVA_HEAD = """import java.io.*;
import java.util.*;

public class Main {
    static String[] tok;
    static int pos = 0;

    static void readInput() throws IOException {
        tok = new String(System.in.readAllBytes()).trim().split("\\\\s+");
    }

    static int nextInt() {
        return Integer.parseInt(tok[pos++]);
    }

    static int[] readArr() {
        int[] a = new int[nextInt()];
        for (int i = 0; i < a.length; i++) a[i] = nextInt();
        return a;
    }

    static String join(int[] a) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < a.length; i++) sb.append(i > 0 ? " " : "").append(a[i]);
        return sb.toString();
    }

"""

JAVA_LL = """    static class ListNode {
        int val;
        ListNode next;
        ListNode(int val) { this.val = val; }
    }

    static ListNode build(int[] a) {
        ListNode dummy = new ListNode(0), tail = dummy;
        for (int x : a) tail = tail.next = new ListNode(x);
        return dummy.next;
    }

    static void printList(ListNode head) {
        StringBuilder sb = new StringBuilder();
        for (; head != null; head = head.next) sb.append(sb.length() > 0 ? " " : "").append(head.val);
        System.out.println(sb);
    }

"""

JAVA_LINE_HEAD = """import java.io.*;
import java.util.*;

public class Main {
"""


def jmain(body):
    return "\n    public static void main(String[] args) throws IOException {\n" + body + "    }\n}\n"


def jmain_tok(body):
    return jmain("        readInput();\n" + body)


def cmain(body):
    return "\nint main() {\n" + body + "    return 0;\n}\n"


def py_stub(sig, ret):
    return f"{sig}\n    # Type the solution here\n    return {ret}\n"


def c_stub(sig, ret, indent=""):
    return f"{indent}{sig} {{\n{indent}    // Type the solution here\n{indent}    return {ret};\n{indent}}}\n"


def j_stub(sig, ret):
    return c_stub("static " + sig, ret, "    ")


# ---------------------------------------------------------------- questions
# Each: title (dojo name), count (appearances in Blue belt tests), url, difficulty, lc (LeetCode slug for the
# statement) or statement/constraints (GfG, written here), input/output format, examples (inputs), gen (more
# inputs; examples + gen = 10), py/cpp/java blocks, ref (Python reference solution, between the Python prefix and suffix).

Q = []


def q(**kw):
    Q.append(kw)


R = random.Random(31)


def ints(n, lo, hi):
    return [R.randint(lo, hi) for _ in range(n)]


# Spiral Matrix
def mat(m):
    return f"{len(m)} {len(m[0])}\n" + "".join(" ".join(map(str, r)) + "\n" for r in m)


q(title="Spiral Matrix Traversal", count=2, difficulty="Medium", url="https://leetcode.com/problems/spiral-matrix/", lc="spiral-matrix",
  input_format="<p>The first line contains two integers <code>m</code> and <code>n</code>. Each of the next <code>m</code> lines contains <code>n</code> integers: a row of <code>matrix</code>.</p>",
  output_format="<p>Print all elements of the matrix in spiral order, separated by spaces.</p>",
  examples=[mat([[1, 2, 3], [4, 5, 6], [7, 8, 9]]), mat([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]])],
  gen=[mat([[7]]), mat([[1, 2, 3, 4, 5]]), mat([[1], [2], [3], [4]]), mat([[1, 2], [3, 4]]), mat([[R.randint(-100, 100) for _ in range(3)] for _ in range(6)]),
       mat([[R.randint(-100, 100) for _ in range(7)] for _ in range(2)]), mat([[R.randint(-100, 100) for _ in range(10)] for _ in range(10)]), mat([[R.randint(-100, 100) for _ in range(9)] for _ in range(10)])],
  py=(PY_IO + "m, n = read_int(), read_int()\nmatrix = [[read_int() for _ in range(n)] for _ in range(m)]\n\n\n", py_stub("def spiral_order(matrix):", "[]"), "\n\nprint(\" \".join(map(str, spiral_order(matrix))))\n"),
  cpp=(CPP_HEAD, c_stub("vector<int> spiralOrder(vector<vector<int>>& matrix)", "{}"), cmain("    int m, n;\n    cin >> m >> n;\n    vector<vector<int>> matrix(m, vector<int>(n));\n    for (auto& row : matrix)\n        for (int& x : row) cin >> x;\n    printVec(spiralOrder(matrix));\n")),
  java=(JAVA_HEAD, j_stub("List<Integer> spiralOrder(int[][] matrix)", "new ArrayList<>()"), jmain_tok("        int m = nextInt(), n = nextInt();\n        int[][] matrix = new int[m][n];\n        for (int[] row : matrix)\n            for (int j = 0; j < n; j++) row[j] = nextInt();\n        StringBuilder sb = new StringBuilder();\n        for (int x : spiralOrder(matrix)) sb.append(sb.length() > 0 ? \" \" : \"\").append(x);\n        System.out.println(sb);\n")),
  ref="""def spiral_order(matrix):
    out = []
    top, bottom, left, right = 0, len(matrix) - 1, 0, len(matrix[0]) - 1
    while top <= bottom and left <= right:
        out += matrix[top][left:right + 1]
        out += [matrix[i][right] for i in range(top + 1, bottom + 1)]
        if top < bottom and left < right:
            out += matrix[bottom][left:right][::-1]
            out += [matrix[i][left] for i in range(bottom - 1, top, -1)]
        top, bottom, left, right = top + 1, bottom - 1, left + 1, right - 1
    return out
""")


# Set Mismatch
def mismatch(n):
    a = list(range(1, n + 1))
    i, j = R.sample(range(n), 2)
    a[i] = a[j]
    R.shuffle(a)
    return a


q(title="Set Mismatch", count=2, difficulty="Easy", url="https://leetcode.com/problems/set-mismatch/", lc="set-mismatch",
  input_format="<p>The first line contains <code>n</code>, the length of <code>nums</code>. The second line contains <code>n</code> integers: <code>nums</code>.</p>",
  output_format="<p>Print two integers separated by a space: the number that occurs twice, then the missing number.</p>",
  examples=[arr([1, 2, 2, 4]), arr([1, 1])],
  gen=[arr([2, 2]), arr([3, 2, 3, 4, 6, 5]), arr([1, 5, 3, 2, 2, 7, 6, 4, 8, 9]), arr([2, 3, 4, 5, 5]), arr(mismatch(10)), arr(mismatch(57)), arr(mismatch(1000)), arr(mismatch(3500))],
  py=(PY_IO + "nums = read_list()\n\n\n", py_stub("def find_error_nums(nums):", "[0, 0]"), "\n\nprint(\" \".join(map(str, find_error_nums(nums))))\n"),
  cpp=(CPP_HEAD, c_stub("vector<int> findErrorNums(vector<int>& nums)", "{0, 0}"), cmain("    vector<int> nums = readVec();\n    printVec(findErrorNums(nums));\n")),
  java=(JAVA_HEAD, j_stub("int[] findErrorNums(int[] nums)", "new int[]{0, 0}"), jmain_tok("        int[] nums = readArr();\n        System.out.println(join(findErrorNums(nums)));\n")),
  ref="""def find_error_nums(nums):
    n = len(nums)
    dup = sum(nums) - sum(set(nums))
    return [dup, n * (n + 1) // 2 - sum(set(nums))]
""")

# 3Sum
q(title="3Sum", count=2, difficulty="Medium", url="https://leetcode.com/problems/3sum/", lc="3sum",
  input_format="<p>The first line contains <code>n</code>, the length of <code>nums</code>. The second line contains <code>n</code> integers: <code>nums</code>.</p>",
  output_format="<p>Print each triplet on its own line as three space-separated integers. The locked code sorts each triplet and the list of triplets, so return them in any order. Print nothing if there are no triplets.</p>",
  examples=[arr([-1, 0, 1, 2, -1, -4]), arr([0, 1, 1]), arr([0, 0, 0])],
  gen=[arr([0, 0, 0, 0, 0]), arr([1, 2, 3, 4]), arr([-2, 0, 1, 1, 2]), arr([-4, -2, -2, -2, 0, 1, 2, 2, 2, 3, 3, 4, 4, 6, 6]), arr(ints(40, -10, 10)), arr(ints(300, -1000, 1000)), arr(ints(400, -100000, 100000))],
  py=(PY_IO + "nums = read_list()\n\n\n", py_stub("def three_sum(nums):", "[]"), "\n\nfor t in sorted(sorted(t) for t in three_sum(nums)):\n    print(\" \".join(map(str, t)))\n"),
  cpp=(CPP_HEAD, c_stub("vector<vector<int>> threeSum(vector<int>& nums)", "{}"), cmain("    vector<int> nums = readVec();\n    vector<vector<int>> res = threeSum(nums);\n    for (auto& t : res) sort(t.begin(), t.end());\n    sort(res.begin(), res.end());\n    for (auto& t : res) printVec(t);\n")),
  java=(JAVA_HEAD, j_stub("List<List<Integer>> threeSum(int[] nums)", "new ArrayList<>()"), jmain_tok("        int[] nums = readArr();\n        List<int[]> res = new ArrayList<>();\n        for (List<Integer> t : threeSum(nums)) {\n            int[] a = t.stream().mapToInt(Integer::intValue).toArray();\n            Arrays.sort(a);\n            res.add(a);\n        }\n        res.sort(Arrays::compare);\n        StringBuilder sb = new StringBuilder();\n        for (int[] a : res) sb.append(join(a)).append(\"\\n\");\n        System.out.print(sb);\n")),
  ref="""def three_sum(nums):
    nums = sorted(nums)
    res = []
    for i in range(len(nums) - 2):
        if i and nums[i] == nums[i - 1]:
            continue
        lo, hi = i + 1, len(nums) - 1
        while lo < hi:
            s = nums[i] + nums[lo] + nums[hi]
            if s < 0:
                lo += 1
            elif s > 0:
                hi -= 1
            else:
                res.append([nums[i], nums[lo], nums[hi]])
                lo += 1
                while lo < hi and nums[lo] == nums[lo - 1]:
                    lo += 1
                hi -= 1
    return res
""")

# Sort List
q(title="Sort List", count=1, difficulty="Medium", url="https://leetcode.com/problems/sort-list/", lc="sort-list",
  input_format="<p>The first line contains <code>n</code>, the number of nodes. The second line contains <code>n</code> integers: the node values from head to tail.</p>",
  output_format="<p>Print the values of the sorted list from head to tail, separated by spaces. Print an empty line if the list is empty.</p>",
  examples=[arr([4, 2, 1, 3]), arr([-1, 5, 3, 4, 0]), arr([])],
  gen=[arr([7]), arr([2, 1]), arr([1, 2, 3, 4, 5]), arr([5, 5, 5, 5]), arr([9, 8, 7, 6, 5, 4, 3, 2, 1, 0, -1]), arr(ints(1000, -100000, 100000)), arr(ints(3000, -100000, 100000))],
  py=(PY_IO + PY_LL + "head = build(read_list())\n\n\n", py_stub("def sort_list(head):", "head"), "\n\nprint_list(sort_list(head))\n"),
  cpp=(CPP_HEAD + CPP_LL, c_stub("ListNode* sortList(ListNode* head)", "head"), cmain("    ListNode* head = build(readVec());\n    printList(sortList(head));\n")),
  java=(JAVA_HEAD + JAVA_LL, j_stub("ListNode sortList(ListNode head)", "head"), jmain_tok("        ListNode head = build(readArr());\n        printList(sortList(head));\n")),
  ref="""def sort_list(head):
    if not head or not head.next:
        return head
    slow, fast = head, head.next
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
    mid, slow.next = slow.next, None
    a, b = sort_list(head), sort_list(mid)
    dummy = tail = ListNode()
    while a and b:
        if a.val <= b.val:
            tail.next, a = a, a.next
        else:
            tail.next, b = b, b.next
        tail = tail.next
    tail.next = a or b
    return dummy.next
""")


# 3Sum Closest: random tests must have exactly one closest sum (LeetCode guarantees it).
def closest_case(n, lo, hi, tlo, thi):
    while True:
        a, t = ints(n, lo, hi), R.randint(tlo, thi)
        s = sorted(a)
        best = set()
        bd = None
        for i in range(n - 2):
            l, h = i + 1, n - 1
            while l < h:
                x = s[i] + s[l] + s[h]
                d = abs(x - t)
                if bd is None or d < bd:
                    bd, best = d, {x}
                elif d == bd:
                    best.add(x)
                if x < t:
                    l += 1
                elif x > t:
                    h -= 1
                else:
                    break
        if len(best) == 1:
            return arr(a) + line(t)


q(title="3Sum Closest", count=1, difficulty="Medium", url="https://leetcode.com/problems/3sum-closest/", lc="3sum-closest",
  input_format="<p>The first line contains <code>n</code>, the length of <code>nums</code>. The second line contains <code>n</code> integers: <code>nums</code>. The third line contains <code>target</code>.</p>",
  output_format="<p>Print the sum of the three integers closest to <code>target</code>.</p>",
  examples=[arr([-1, 2, 1, -4]) + line(1), arr([0, 0, 0]) + line(1)],
  gen=[arr([1, 1, 1, 0]) + line(-100), arr([1, 2, 3]) + line(6), arr([4, 0, 5, -5, 3, 3, 0, -4, -5]) + line(-2), arr([-1000, -1000, -1000, 1000]) + line(10000),
       closest_case(10, -20, 20, -30, 30), closest_case(50, -1000, 1000, -3000, 3000), closest_case(300, -1000, 1000, -10000, 10000), closest_case(500, -1000, 1000, -500, 500)],
  py=(PY_IO + "nums = read_list()\ntarget = read_int()\n\n\n", py_stub("def three_sum_closest(nums, target):", "0"), "\n\nprint(three_sum_closest(nums, target))\n"),
  cpp=(CPP_HEAD, c_stub("int threeSumClosest(vector<int>& nums, int target)", "0"), cmain("    vector<int> nums = readVec();\n    int target;\n    cin >> target;\n    cout << threeSumClosest(nums, target) << \"\\n\";\n")),
  java=(JAVA_HEAD, j_stub("int threeSumClosest(int[] nums, int target)", "0"), jmain_tok("        int[] nums = readArr();\n        int target = nextInt();\n        System.out.println(threeSumClosest(nums, target));\n")),
  ref="""def three_sum_closest(nums, target):
    nums = sorted(nums)
    best = nums[0] + nums[1] + nums[2]
    for i in range(len(nums) - 2):
        lo, hi = i + 1, len(nums) - 1
        while lo < hi:
            s = nums[i] + nums[lo] + nums[hi]
            if abs(s - target) < abs(best - target):
                best = s
            if s < target:
                lo += 1
            elif s > target:
                hi -= 1
            else:
                return s
    return best
""")

BOOL_PY = '\n\nprint("true" if {call} else "false")\n'
BOOL_C = '    cout << ({call} ? "true" : "false") << "\\n";\n'

# Happy Number
q(title="Happy Number", count=1, difficulty="Easy", url="https://leetcode.com/problems/happy-number/", lc="happy-number",
  input_format="<p>A single integer <code>n</code>.</p>",
  output_format="<p>Print <code>true</code> if <code>n</code> is a happy number, otherwise <code>false</code>.</p>",
  examples=[line(19), line(2)],
  gen=[line(1), line(7), line(4), line(100), line(1111111), line(2147483647), line(989898), line(3)],
  py=(PY_IO + "n = read_int()\n\n\n", py_stub("def is_happy(n):", "False"), BOOL_PY.format(call="is_happy(n)")),
  cpp=(CPP_HEAD, c_stub("bool isHappy(int n)", "false"), cmain("    int n;\n    cin >> n;\n" + BOOL_C.format(call="isHappy(n)"))),
  java=(JAVA_HEAD, j_stub("boolean isHappy(int n)", "false"), jmain_tok("        int n = nextInt();\n        System.out.println(isHappy(n));\n")),
  ref="""def is_happy(n):
    seen = set()
    while n != 1 and n not in seen:
        seen.add(n)
        n = sum(int(d) ** 2 for d in str(n))
    return n == 1
""")

# Linked List Cycle
q(title="Linked List Cycle Detection", count=2, difficulty="Easy", url="https://leetcode.com/problems/linked-list-cycle/", lc="linked-list-cycle",
  input_format="<p>The first line contains <code>n</code>, the number of nodes. The second line contains <code>n</code> integers: the node values from head to tail. The third line contains <code>pos</code>: the index of the node the tail links back to, or <code>-1</code> for no cycle. Your function only gets <code>head</code>.</p>",
  output_format="<p>Print <code>true</code> if the list has a cycle, otherwise <code>false</code>.</p>",
  examples=[arr([3, 2, 0, -4]) + line(1), arr([1, 2]) + line(0), arr([1]) + line(-1)],
  gen=[arr([]) + line(-1), arr([5]) + line(0), arr([1, 2, 3, 4, 5]) + line(-1), arr([1, 2, 3, 4, 5]) + line(4), arr([1, 1, 1, 1]) + line(-1), arr(ints(1500, -100000, 100000)) + line(750), arr(ints(2500, -100000, 100000)) + line(-1)],
  py=(PY_IO + PY_LL + "vals = read_list()\nhead = build(vals)\ncycle_at = read_int()\nif cycle_at >= 0:\n    tail = node = head\n    while tail.next:\n        tail = tail.next\n    for _ in range(cycle_at):\n        node = node.next\n    tail.next = node\n\n\n", py_stub("def has_cycle(head):", "False"), BOOL_PY.format(call="has_cycle(head)")),
  cpp=(CPP_HEAD + CPP_LL, c_stub("bool hasCycle(ListNode* head)", "false"), cmain("    vector<int> vals = readVec();\n    ListNode* head = build(vals);\n    int cyclePos;\n    cin >> cyclePos;\n    if (cyclePos >= 0) {\n        ListNode *tail = head, *node = head;\n        while (tail->next) tail = tail->next;\n        while (cyclePos--) node = node->next;\n        tail->next = node;\n    }\n" + BOOL_C.format(call="hasCycle(head)"))),
  java=(JAVA_HEAD + JAVA_LL, j_stub("boolean hasCycle(ListNode head)", "false"), jmain_tok("        ListNode head = build(readArr());\n        int cyclePos = nextInt();\n        if (cyclePos >= 0) {\n            ListNode tail = head, node = head;\n            while (tail.next != null) tail = tail.next;\n            while (cyclePos-- > 0) node = node.next;\n            tail.next = node;\n        }\n        System.out.println(hasCycle(head));\n")),
  ref="""def has_cycle(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
        if slow is fast:
            return True
    return False
""")


# Palindrome Linked List
def pal(n):
    h = ints(n // 2, 0, 9)
    return h + ([R.randint(0, 9)] if n % 2 else []) + h[::-1]


def not_pal(n):
    a = pal(n)
    a[n // 3] = (a[n // 3] + 1) % 10  # its mirror a[n - 1 - n // 3] is unchanged
    return a


q(title="Palindrome Linked List", count=2, difficulty="Easy", url="https://leetcode.com/problems/palindrome-linked-list/", lc="palindrome-linked-list",
  input_format="<p>The first line contains <code>n</code>, the number of nodes. The second line contains <code>n</code> integers: the node values from head to tail.</p>",
  output_format="<p>Print <code>true</code> if the list is a palindrome, otherwise <code>false</code>.</p>",
  examples=[arr([1, 2, 2, 1]), arr([1, 2])],
  gen=[arr([7]), arr([1, 2, 1]), arr([1, 1, 2, 1]), arr([1, 0, 0]), arr(pal(11)), arr(pal(3000)), arr(not_pal(7998)), arr(pal(9000))],
  py=(PY_IO + PY_LL + "head = build(read_list())\n\n\n", py_stub("def is_palindrome(head):", "False"), BOOL_PY.format(call="is_palindrome(head)")),
  cpp=(CPP_HEAD + CPP_LL, c_stub("bool isPalindrome(ListNode* head)", "false"), cmain("    ListNode* head = build(readVec());\n" + BOOL_C.format(call="isPalindrome(head)"))),
  java=(JAVA_HEAD + JAVA_LL, j_stub("boolean isPalindrome(ListNode head)", "false"), jmain_tok("        ListNode head = build(readArr());\n        System.out.println(isPalindrome(head));\n")),
  ref="""def is_palindrome(head):
    vals = []
    while head:
        vals.append(head.val)
        head = head.next
    return vals == vals[::-1]
""")


# Next Greater Element I
def nge(n1, n2):
    b = R.sample(range(0, 10001), n2)
    return arr(R.sample(b, n1)) + arr(b)


q(title="Next Greater Element I", count=1, difficulty="Easy", url="https://leetcode.com/problems/next-greater-element-i/", lc="next-greater-element-i",
  input_format="<p>The first line contains the length of <code>nums1</code> and the second line its values. The third line contains the length of <code>nums2</code> and the fourth line its values.</p>",
  output_format="<p>Print the answer array, separated by spaces.</p>",
  examples=[arr([4, 1, 2]) + arr([1, 3, 4, 2]), arr([2, 4]) + arr([1, 2, 3, 4])],
  gen=[arr([5]) + arr([5]), arr([1, 2, 3]) + arr([3, 2, 1]), arr([1, 3, 5, 2, 4]) + arr([6, 5, 4, 3, 2, 1, 7]), arr([9, 1]) + arr([1, 9]), nge(5, 10), nge(100, 300), nge(500, 1000), nge(1000, 1000)],
  py=(PY_IO + "nums1 = read_list()\nnums2 = read_list()\n\n\n", py_stub("def next_greater_element(nums1, nums2):", "[]"), "\n\nprint(\" \".join(map(str, next_greater_element(nums1, nums2))))\n"),
  cpp=(CPP_HEAD, c_stub("vector<int> nextGreaterElement(vector<int>& nums1, vector<int>& nums2)", "{}"), cmain("    vector<int> nums1 = readVec();\n    vector<int> nums2 = readVec();\n    printVec(nextGreaterElement(nums1, nums2));\n")),
  java=(JAVA_HEAD, j_stub("int[] nextGreaterElement(int[] nums1, int[] nums2)", "new int[0]"), jmain_tok("        int[] nums1 = readArr();\n        int[] nums2 = readArr();\n        System.out.println(join(nextGreaterElement(nums1, nums2)));\n")),
  ref="""def next_greater_element(nums1, nums2):
    nxt, stack = {}, []
    for x in nums2:
        while stack and stack[-1] < x:
            nxt[stack.pop()] = x
        stack.append(x)
    return [nxt.get(x, -1) for x in nums1]
""")

# Subarray Sum Equals K
q(title="Subarray Sum Equals K", count=2, difficulty="Medium", url="https://leetcode.com/problems/subarray-sum-equals-k/", lc="subarray-sum-equals-k",
  input_format="<p>The first line contains <code>n</code>, the length of <code>nums</code>. The second line contains <code>n</code> integers: <code>nums</code>. The third line contains <code>k</code>.</p>",
  output_format="<p>Print the total number of subarrays whose sum equals <code>k</code>.</p>",
  examples=[arr([1, 1, 1]) + line(2), arr([1, 2, 3]) + line(3)],
  gen=[arr([5]) + line(5), arr([5]) + line(-5), arr([0, 0, 0, 0]) + line(0), arr([1, -1, 1, -1, 1]) + line(0), arr([3, 4, 7, 2, -3, 1, 4, 2]) + line(7), arr(ints(200, -5, 5)) + line(3), arr(ints(2000, -10, 10)) + line(-4), arr(ints(3500, -1000, 1000)) + line(1000)],
  py=(PY_IO + "nums = read_list()\nk = read_int()\n\n\n", py_stub("def subarray_sum(nums, k):", "0"), "\n\nprint(subarray_sum(nums, k))\n"),
  cpp=(CPP_HEAD, c_stub("int subarraySum(vector<int>& nums, int k)", "0"), cmain("    vector<int> nums = readVec();\n    int k;\n    cin >> k;\n    cout << subarraySum(nums, k) << \"\\n\";\n")),
  java=(JAVA_HEAD, j_stub("int subarraySum(int[] nums, int k)", "0"), jmain_tok("        int[] nums = readArr();\n        int k = nextInt();\n        System.out.println(subarraySum(nums, k));\n")),
  ref="""def subarray_sum(nums, k):
    seen, s, count = {0: 1}, 0, 0
    for x in nums:
        s += x
        count += seen.get(s - k, 0)
        seen[s] = seen.get(s, 0) + 1
    return count
""")


# Find the Duplicate Number
def dup_case(n, times):
    d = R.randint(1, n)
    rest = R.sample([x for x in range(1, n + 1) if x != d], n + 1 - times)
    a = rest + [d] * times
    R.shuffle(a)
    return arr(a)


q(title="Find the Duplicate Number", count=2, difficulty="Medium", url="https://leetcode.com/problems/find-the-duplicate-number/", lc="find-the-duplicate-number",
  input_format="<p>The first line contains the length of <code>nums</code> (that is, <code>n + 1</code>). The second line contains the values of <code>nums</code>.</p>",
  output_format="<p>Print the repeated number.</p>",
  examples=[arr([1, 3, 4, 2, 2]), arr([3, 1, 3, 4, 2]), arr([3, 3, 3, 3, 3])],
  gen=[arr([1, 1]), arr([2, 2, 2]), arr([1, 4, 4, 2, 4]), dup_case(10, 2), dup_case(100, 7), dup_case(2000, 2), dup_case(3500, 600)],
  py=(PY_IO + "nums = read_list()\n\n\n", py_stub("def find_duplicate(nums):", "0"), "\n\nprint(find_duplicate(nums))\n"),
  cpp=(CPP_HEAD, c_stub("int findDuplicate(vector<int>& nums)", "0"), cmain("    vector<int> nums = readVec();\n    cout << findDuplicate(nums) << \"\\n\";\n")),
  java=(JAVA_HEAD, j_stub("int findDuplicate(int[] nums)", "0"), jmain_tok("        int[] nums = readArr();\n        System.out.println(findDuplicate(nums));\n")),
  ref="""def find_duplicate(nums):
    slow = fast = nums[0]
    while True:
        slow, fast = nums[slow], nums[nums[fast]]
        if slow == fast:
            break
    slow = nums[0]
    while slow != fast:
        slow, fast = nums[slow], nums[fast]
    return slow
""")


# Add Two Numbers
def digits(n):
    d = ints(n, 0, 9)
    if n > 1 and d[-1] == 0:
        d[-1] = R.randint(1, 9)
    return d


q(title="Add Two Numbers", count=1, difficulty="Medium", url="https://leetcode.com/problems/add-two-numbers/", lc="add-two-numbers",
  input_format="<p>The first line contains the number of nodes of <code>l1</code> and the second line its digits from head to tail (that is, in reverse order). The third and fourth lines give <code>l2</code> the same way.</p>",
  output_format="<p>Print the digits of the sum list from head to tail, separated by spaces.</p>",
  examples=[arr([2, 4, 3]) + arr([5, 6, 4]), arr([0]) + arr([0]), arr([9, 9, 9, 9, 9, 9, 9]) + arr([9, 9, 9, 9])],
  gen=[arr([5]) + arr([5]), arr([1]) + arr([9, 9, 9]), arr([0]) + arr([7, 3]), arr([1, 8]) + arr([0]), arr(digits(20)) + arr(digits(35)), arr(digits(100)) + arr(digits(100)), arr([9] * 100) + arr([1])],
  py=(PY_IO + PY_LL + "l1 = build(read_list())\nl2 = build(read_list())\n\n\n", py_stub("def add_two_numbers(l1, l2):", "None"), "\n\nprint_list(add_two_numbers(l1, l2))\n"),
  cpp=(CPP_HEAD + CPP_LL, c_stub("ListNode* addTwoNumbers(ListNode* l1, ListNode* l2)", "nullptr"), cmain("    ListNode* l1 = build(readVec());\n    ListNode* l2 = build(readVec());\n    printList(addTwoNumbers(l1, l2));\n")),
  java=(JAVA_HEAD + JAVA_LL, j_stub("ListNode addTwoNumbers(ListNode l1, ListNode l2)", "null"), jmain_tok("        ListNode l1 = build(readArr());\n        ListNode l2 = build(readArr());\n        printList(addTwoNumbers(l1, l2));\n")),
  ref="""def add_two_numbers(l1, l2):
    dummy = tail = ListNode()
    carry = 0
    while l1 or l2 or carry:
        s = carry + (l1.val if l1 else 0) + (l2.val if l2 else 0)
        carry, d = divmod(s, 10)
        tail.next = ListNode(d)
        tail = tail.next
        l1 = l1 and l1.next
        l2 = l2 and l2.next
    return dummy.next
""")

# String questions read one line, so they skip the token reader.
PY_LINE = "import sys\n\ns = sys.stdin.readline().rstrip(\"\\n\")\n\n\n"
CPP_LINE_MAIN = "    string s;\n    getline(cin, s);\n"
JAVA_LINE_MAIN = "        String s = new BufferedReader(new InputStreamReader(System.in)).readLine();\n        if (s == null) s = \"\";\n"


def word(n, alphabet):
    return "".join(R.choice(alphabet) for _ in range(n))


def nested_pairs(n):
    h = word(n, "abc")
    return h + h[::-1]


q(title="Remove All Adjacent Duplicates", count=2, difficulty="Easy", url="https://leetcode.com/problems/remove-all-adjacent-duplicates-in-string/", lc="remove-all-adjacent-duplicates-in-string",
  input_format="<p>A single line containing the string <code>s</code>.</p>",
  output_format="<p>Print the final string after all duplicate removals. Print an empty line if nothing is left.</p>",
  examples=[line("abbaca"), line("azxxzy")],
  gen=[line("a"), line("aa"), line("abc"), line("aaa"), line("abccbaxy"), line(word(50, "ab")), line(nested_pairs(5000) + "z"), line(word(19000, "abc"))],
  py=(PY_LINE, py_stub("def remove_duplicates(s):", "s"), "\n\nprint(remove_duplicates(s))\n"),
  cpp=(CPP_HEAD, c_stub("string removeDuplicates(string s)", "s"), cmain(CPP_LINE_MAIN + "    cout << removeDuplicates(s) << \"\\n\";\n")),
  java=(JAVA_LINE_HEAD, j_stub("String removeDuplicates(String s)", "s"), jmain(JAVA_LINE_MAIN + "        System.out.println(removeDuplicates(s));\n")),
  ref="""def remove_duplicates(s):
    stack = []
    for c in s:
        if stack and stack[-1] == c:
            stack.pop()
        else:
            stack.append(c)
    return "".join(stack)
""")

# K-diff Pairs
q(title="K-diff Pairs in an Array", count=1, difficulty="Medium", url="https://leetcode.com/problems/k-diff-pairs-in-an-array/", lc="k-diff-pairs-in-an-array",
  input_format="<p>The first line contains <code>n</code>, the length of <code>nums</code>. The second line contains <code>n</code> integers: <code>nums</code>. The third line contains <code>k</code>.</p>",
  output_format="<p>Print the number of unique k-diff pairs.</p>",
  examples=[arr([3, 1, 4, 1, 5]) + line(2), arr([1, 2, 3, 4, 5]) + line(1), arr([1, 3, 1, 5, 4]) + line(0)],
  gen=[arr([1]) + line(0), arr([1, 1, 1, 1]) + line(0), arr([1, 1, 1, 2, 2]) + line(1), arr([-1, -2, -3]) + line(1), arr([1, 5, 9]) + line(10000000), arr(ints(1000, -50, 50)) + line(7), arr(ints(1800, -10000000, 10000000)) + line(1000)],
  py=(PY_IO + "nums = read_list()\nk = read_int()\n\n\n", py_stub("def find_pairs(nums, k):", "0"), "\n\nprint(find_pairs(nums, k))\n"),
  cpp=(CPP_HEAD, c_stub("int findPairs(vector<int>& nums, int k)", "0"), cmain("    vector<int> nums = readVec();\n    int k;\n    cin >> k;\n    cout << findPairs(nums, k) << \"\\n\";\n")),
  java=(JAVA_HEAD, j_stub("int findPairs(int[] nums, int k)", "0"), jmain_tok("        int[] nums = readArr();\n        int k = nextInt();\n        System.out.println(findPairs(nums, k));\n")),
  ref="""def find_pairs(nums, k):
    from collections import Counter
    c = Counter(nums)
    if k == 0:
        return sum(1 for v in c.values() if v > 1)
    return sum(1 for x in c if x + k in c)
""")

# Partition List
q(title="Partition List", count=2, difficulty="Medium", url="https://leetcode.com/problems/partition-list/", lc="partition-list",
  input_format="<p>The first line contains <code>n</code>, the number of nodes. The second line contains <code>n</code> integers: the node values from head to tail. The third line contains <code>x</code>.</p>",
  output_format="<p>Print the values of the partitioned list from head to tail, separated by spaces. Print an empty line if the list is empty.</p>",
  examples=[arr([1, 4, 3, 2, 5, 2]) + line(3), arr([2, 1]) + line(2)],
  gen=[arr([]) + line(0), arr([1]) + line(2), arr([3, 3, 3]) + line(3), arr([5, 4, 3, 2, 1]) + line(6), arr([1, 2, 3, 4, 5]) + line(-200), arr([-3, 7, 0, -1, 7, 2, -3, 9]) + line(0), arr(ints(100, -100, 100)) + line(10), arr(ints(200, -100, 100)) + line(-37)],
  py=(PY_IO + PY_LL + "head = build(read_list())\nx = read_int()\n\n\n", py_stub("def partition(head, x):", "head"), "\n\nprint_list(partition(head, x))\n"),
  cpp=(CPP_HEAD + CPP_LL, c_stub("ListNode* partition(ListNode* head, int x)", "head"), cmain("    ListNode* head = build(readVec());\n    int x;\n    cin >> x;\n    printList(partition(head, x));\n")),
  java=(JAVA_HEAD + JAVA_LL, j_stub("ListNode partition(ListNode head, int x)", "head"), jmain_tok("        ListNode head = build(readArr());\n        int x = nextInt();\n        printList(partition(head, x));\n")),
  ref="""def partition(head, x):
    small = s = ListNode()
    big = b = ListNode()
    while head:
        if head.val < x:
            s.next = head
            s = s.next
        else:
            b.next = head
            b = b.next
        head = head.next
    b.next = None
    s.next = big.next
    return small.next
""")

# Largest Rectangle in Histogram
q(title="Largest Rectangle in Histogram", count=2, difficulty="Hard", url="https://leetcode.com/problems/largest-rectangle-in-histogram/", lc="largest-rectangle-in-histogram",
  input_format="<p>The first line contains <code>n</code>, the number of bars. The second line contains <code>n</code> integers: <code>heights</code>.</p>",
  output_format="<p>Print the area of the largest rectangle.</p>",
  examples=[arr([2, 1, 5, 6, 2, 3]), arr([2, 4])],
  gen=[arr([0]), arr([7]), arr([3, 3, 3, 3]), arr([1, 2, 3, 4, 5]), arr([5, 4, 3, 2, 1]), arr([6, 2, 5, 4, 5, 1, 6]), arr(ints(3000, 0, 10000)), arr(list(range(1, 4001)))],
  py=(PY_IO + "heights = read_list()\n\n\n", py_stub("def largest_rectangle_area(heights):", "0"), "\n\nprint(largest_rectangle_area(heights))\n"),
  cpp=(CPP_HEAD, c_stub("int largestRectangleArea(vector<int>& heights)", "0"), cmain("    vector<int> heights = readVec();\n    cout << largestRectangleArea(heights) << \"\\n\";\n")),
  java=(JAVA_HEAD, j_stub("int largestRectangleArea(int[] heights)", "0"), jmain_tok("        int[] heights = readArr();\n        System.out.println(largestRectangleArea(heights));\n")),
  ref="""def largest_rectangle_area(heights):
    stack, best = [], 0
    for i, h in enumerate(heights + [0]):
        start = i
        while stack and stack[-1][1] >= h:
            j, hh = stack.pop()
            best = max(best, hh * (i - j))
            start = j
        stack.append((start, h))
    return best
""")


# Stock Span (GfG)
q(title="Stock Span", count=1, difficulty="Medium", url="https://www.geeksforgeeks.org/the-stock-span-problem/",
  statement="<p>The stock span problem is a financial problem where we have a series of daily price quotes for a stock and we need to calculate the span of the stock's price for all days.</p><p>Given an array <code>arr[]</code> of daily stock prices, the stock span for the i-th day is the number of consecutive days up to day i (including day i itself) for which the price of the stock is less than or equal to the price on day i. Return the span of stock prices for each day.</p>",
  constraints="<ul><li><code>1 &lt;= arr.length &lt;= 10<sup>5</sup></code></li><li><code>1 &lt;= arr[i] &lt;= 10<sup>5</sup></code></li></ul>",
  explanations=["Day 1 (100): span 1. Day 2 (80): span 1 because 100 &gt; 80. Day 3 (90): span 2 because 80 &lt;= 90 but 100 &gt; 90. Day 4 (120): span 4 because all earlier prices are &lt;= 120.",
                "Day 4 (90) covers 10, 4 and 5, so its span is 4. Day 5 (120) covers every earlier day. Day 6 (80) has span 1 because 120 &gt; 80."],
  input_format="<p>The first line contains <code>n</code>, the number of days. The second line contains <code>n</code> integers: <code>arr</code>.</p>",
  output_format="<p>Print the span of each day, separated by spaces.</p>",
  examples=[arr([100, 80, 90, 120]), arr([10, 4, 5, 90, 120, 80])],
  gen=[arr([5]), arr([7, 7, 7, 7]), arr([1, 2, 3, 4, 5]), arr([5, 4, 3, 2, 1]), arr([100, 80, 60, 70, 60, 75, 85]), arr(ints(30, 1, 50)), arr(ints(3000, 1, 100000)), arr(list(range(4000, 0, -2)) + list(range(1, 2001)))],
  py=(PY_IO + "arr = read_list()\n\n\n", py_stub("def calculate_span(arr):", "[]"), "\n\nprint(\" \".join(map(str, calculate_span(arr))))\n"),
  cpp=(CPP_HEAD, c_stub("vector<int> calculateSpan(vector<int>& arr)", "{}"), cmain("    vector<int> arr = readVec();\n    printVec(calculateSpan(arr));\n")),
  java=(JAVA_HEAD, j_stub("int[] calculateSpan(int[] arr)", "new int[0]"), jmain_tok("        int[] arr = readArr();\n        System.out.println(join(calculateSpan(arr)));\n")),
  ref="""def calculate_span(arr):
    stack, out = [], []
    for i, p in enumerate(arr):
        while stack and arr[stack[-1]] <= p:
            stack.pop()
        out.append(i + 1 if not stack else i - stack[-1])
        stack.append(i)
    return out
""")


# Intersection of Two Linked Lists
def inter(m, n, common):
    a, b = ints(m, 1, 100000), ints(n, 1, 100000)
    c = ints(common, 1, 100000)
    return arr(a + c) + arr(b + c) + f"{m} {n}\n" if common else arr(a) + arr(b) + f"{m} {n}\n"


q(title="Intersection of Two Linked Lists", count=1, difficulty="Easy", url="https://leetcode.com/problems/intersection-of-two-linked-lists/", lc="intersection-of-two-linked-lists",
  input_format="<p>Line 1: <code>m</code>, the number of nodes of <code>listA</code>. Line 2: its values. Line 3: <code>n</code>, the number of nodes of <code>listB</code>. Line 4: its values. Line 5: <code>skipA</code> and <code>skipB</code>. The locked code joins the lists so that node <code>skipB</code> of <code>listB</code> onward is node <code>skipA</code> of <code>listA</code> onward. When <code>skipA = m</code> (and <code>skipB = n</code>) the lists do not intersect. Your function only gets <code>headA</code> and <code>headB</code>.</p>",
  output_format="<p>Print <code>Intersected at 'v'</code>, where <code>v</code> is the value of the returned node, or <code>No intersection</code> if your function returns null.</p>",
  examples=[arr([4, 1, 8, 4, 5]) + arr([5, 6, 1, 8, 4, 5]) + "2 3\n", arr([1, 9, 1, 2, 4]) + arr([3, 2, 4]) + "3 1\n", arr([2, 6, 4]) + arr([1, 5]) + "3 2\n"],
  gen=[arr([1]) + arr([1]) + "0 0\n", arr([1]) + arr([1]) + "1 1\n", arr([3]) + arr([2, 3]) + "0 1\n", arr([1, 2, 3, 4]) + arr([9, 9, 9, 9]) + "4 4\n", inter(3, 30, 20), inter(500, 800, 1000), inter(1500, 1500, 0)],
  py=(PY_IO + PY_LL + "head_a = build(read_list())\nvals_b = read_list()\nskip_a, skip_b = read_int(), read_int()\nhead_b = build(vals_b[:skip_b])\nshared = head_a\nfor _ in range(skip_a):\n    shared = shared.next\nif shared:\n    if head_b:\n        tail = head_b\n        while tail.next:\n            tail = tail.next\n        tail.next = shared\n    else:\n        head_b = shared\nelse:\n    head_b = build(vals_b)\n\n\n",
      py_stub("def get_intersection_node(head_a, head_b):", "None"), "\n\nnode = get_intersection_node(head_a, head_b)\nprint(f\"Intersected at '{node.val}'\" if node else \"No intersection\")\n"),
  cpp=(CPP_HEAD + CPP_LL, c_stub("ListNode* getIntersectionNode(ListNode* headA, ListNode* headB)", "nullptr"), cmain("    ListNode* headA = build(readVec());\n    vector<int> valsB = readVec();\n    int skipA, skipB;\n    cin >> skipA >> skipB;\n    ListNode* shared = headA;\n    for (int i = 0; i < skipA; i++) shared = shared->next;\n    ListNode* headB;\n    if (shared) {\n        headB = build(vector<int>(valsB.begin(), valsB.begin() + skipB));\n        if (headB) {\n            ListNode* tail = headB;\n            while (tail->next) tail = tail->next;\n            tail->next = shared;\n        } else {\n            headB = shared;\n        }\n    } else {\n        headB = build(valsB);\n    }\n    ListNode* node = getIntersectionNode(headA, headB);\n    if (node) cout << \"Intersected at '\" << node->val << \"'\\n\";\n    else cout << \"No intersection\\n\";\n")),
  java=(JAVA_HEAD + JAVA_LL, j_stub("ListNode getIntersectionNode(ListNode headA, ListNode headB)", "null"), jmain_tok("        ListNode headA = build(readArr());\n        int[] valsB = readArr();\n        int skipA = nextInt(), skipB = nextInt();\n        ListNode shared = headA;\n        for (int i = 0; i < skipA; i++) shared = shared.next;\n        ListNode headB;\n        if (shared != null) {\n            headB = build(Arrays.copyOf(valsB, skipB));\n            if (headB != null) {\n                ListNode tail = headB;\n                while (tail.next != null) tail = tail.next;\n                tail.next = shared;\n            } else {\n                headB = shared;\n            }\n        } else {\n            headB = build(valsB);\n        }\n        ListNode node = getIntersectionNode(headA, headB);\n        System.out.println(node != null ? \"Intersected at '\" + node.val + \"'\" : \"No intersection\");\n")),
  ref="""def get_intersection_node(head_a, head_b):
    a, b = head_a, head_b
    while a is not b:
        a = a.next if a else head_b
        b = b.next if b else head_a
    return a
""")

# Sliding Window Maximum
q(title="Sliding Window Maximum", count=1, difficulty="Hard", url="https://leetcode.com/problems/sliding-window-maximum/", lc="sliding-window-maximum",
  input_format="<p>The first line contains <code>n</code>, the length of <code>nums</code>. The second line contains <code>n</code> integers: <code>nums</code>. The third line contains <code>k</code>.</p>",
  output_format="<p>Print the maximum of each window, separated by spaces.</p>",
  examples=[arr([1, 3, -1, -3, 5, 3, 6, 7]) + line(3), arr([1]) + line(1)],
  gen=[arr([4, 2]) + line(2), arr([9, 8, 7, 6, 5]) + line(1), arr([1, 2, 3, 4, 5]) + line(5), arr([5, 5, 5, 5]) + line(2), arr([1, 3, 1, 2, 0, 5]) + line(3), arr(ints(50, -10, 10)) + line(7), arr(ints(3000, -10000, 10000)) + line(100), arr(list(range(4000, 0, -1))) + line(1500)],
  py=(PY_IO + "nums = read_list()\nk = read_int()\n\n\n", py_stub("def max_sliding_window(nums, k):", "[]"), "\n\nprint(\" \".join(map(str, max_sliding_window(nums, k))))\n"),
  cpp=(CPP_HEAD, c_stub("vector<int> maxSlidingWindow(vector<int>& nums, int k)", "{}"), cmain("    vector<int> nums = readVec();\n    int k;\n    cin >> k;\n    printVec(maxSlidingWindow(nums, k));\n")),
  java=(JAVA_HEAD, j_stub("int[] maxSlidingWindow(int[] nums, int k)", "new int[0]"), jmain_tok("        int[] nums = readArr();\n        int k = nextInt();\n        System.out.println(join(maxSlidingWindow(nums, k)));\n")),
  ref="""def max_sliding_window(nums, k):
    from collections import deque
    dq, out = deque(), []
    for i, x in enumerate(nums):
        while dq and nums[dq[-1]] <= x:
            dq.pop()
        dq.append(i)
        if dq[0] <= i - k:
            dq.popleft()
        if i >= k - 1:
            out.append(nums[dq[0]])
    return out
""")


# Sort a linked list of 0s, 1s and 2s (GfG)
q(title="Sort Linked List of 0s, 1s and 2s", count=1, difficulty="Easy", url="https://www.geeksforgeeks.org/sort-a-linked-list-of-0s-1s-or-2s/",
  statement="<p>Given the <code>head</code> of a linked list whose nodes hold only the values <code>0</code>, <code>1</code> and <code>2</code>, rearrange the list so that all 0s come first, then all 1s, and all 2s at the end. Return the head of the sorted list.</p>",
  constraints="<ul><li><code>1 &lt;= number of nodes &lt;= 10<sup>5</sup></code></li><li><code>Node.val</code> is <code>0</code>, <code>1</code> or <code>2</code></li></ul>",
  explanations=["All the 0s move to the front, the 2s to the end, and the 1s in between.", "After arranging the 0s, 1s and 2s, the list reads 0, 1, 2, 2."],
  input_format="<p>The first line contains <code>n</code>, the number of nodes. The second line contains <code>n</code> integers: the node values from head to tail.</p>",
  output_format="<p>Print the values of the sorted list from head to tail, separated by spaces.</p>",
  examples=[arr([1, 2, 2, 1, 2, 0, 2, 2]), arr([2, 2, 0, 1])],
  gen=[arr([1]), arr([2, 1, 0]), arr([0, 0, 0]), arr([2, 2, 2, 1, 1]), arr([0, 1, 2, 0, 1, 2]), arr(ints(25, 0, 2)), arr(ints(4000, 0, 2)), arr([2] * 3000 + [1] * 3000 + [0] * 3000)],
  py=(PY_IO + PY_LL + "head = build(read_list())\n\n\n", py_stub("def segregate(head):", "head"), "\n\nprint_list(segregate(head))\n"),
  cpp=(CPP_HEAD + CPP_LL, c_stub("ListNode* segregate(ListNode* head)", "head"), cmain("    ListNode* head = build(readVec());\n    printList(segregate(head));\n")),
  java=(JAVA_HEAD + JAVA_LL, j_stub("ListNode segregate(ListNode head)", "head"), jmain_tok("        ListNode head = build(readArr());\n        printList(segregate(head));\n")),
  ref="""def segregate(head):
    cnt = [0, 0, 0]
    node = head
    while node:
        cnt[node.val] += 1
        node = node.next
    node, v = head, 0
    while node:
        while cnt[v] == 0:
            v += 1
        node.val = v
        cnt[v] -= 1
        node = node.next
    return head
""")

# Trapping Rain Water
q(title="Trapping Rain Water", count=2, difficulty="Hard", url="https://leetcode.com/problems/trapping-rain-water/", lc="trapping-rain-water",
  input_format="<p>The first line contains <code>n</code>, the number of bars. The second line contains <code>n</code> integers: <code>height</code>.</p>",
  output_format="<p>Print the units of water trapped.</p>",
  examples=[arr([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]), arr([4, 2, 0, 3, 2, 5])],
  gen=[arr([5]), arr([1, 2]), arr([3, 0, 3]), arr([1, 2, 3, 4, 5]), arr([5, 4, 1, 2]), arr([0, 0, 0, 0]), arr(ints(3000, 0, 100000)), arr(ints(9000, 0, 10))],
  py=(PY_IO + "height = read_list()\n\n\n", py_stub("def trap(height):", "0"), "\n\nprint(trap(height))\n"),
  cpp=(CPP_HEAD, c_stub("int trap(vector<int>& height)", "0"), cmain("    vector<int> height = readVec();\n    cout << trap(height) << \"\\n\";\n")),
  java=(JAVA_HEAD, j_stub("int trap(int[] height)", "0"), jmain_tok("        int[] height = readArr();\n        System.out.println(trap(height));\n")),
  ref="""def trap(height):
    lo, hi = 0, len(height) - 1
    lmax = rmax = water = 0
    while lo < hi:
        if height[lo] < height[hi]:
            lmax = max(lmax, height[lo])
            water += lmax - height[lo]
            lo += 1
        else:
            rmax = max(rmax, height[hi])
            water += rmax - height[hi]
            hi -= 1
    return water
""")

# Longest Substring Without Repeating Characters (string may hold spaces, so it is read as a whole line)
q(title="Longest Substring Without Repeating Characters", count=2, difficulty="Medium", url="https://leetcode.com/problems/longest-substring-without-repeating-characters/", lc="longest-substring-without-repeating-characters",
  input_format="<p>A single line containing the string <code>s</code>. The line may be empty and may contain spaces.</p>",
  output_format="<p>Print the length of the longest substring without repeating characters.</p>",
  examples=[line("abcabcbb"), line("bbbbb"), line("pwwkew")],
  gen=[line(""), line("a"), line("dvdf"), line("tmmzuxt"), line("a b!c a"), line(word(2000, "abcdefghijklmnopqrstuvwxyz")), line(word(19000, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()"))],
  py=(PY_LINE, py_stub("def length_of_longest_substring(s):", "0"), "\n\nprint(length_of_longest_substring(s))\n"),
  cpp=(CPP_HEAD, c_stub("int lengthOfLongestSubstring(string s)", "0"), cmain(CPP_LINE_MAIN + "    cout << lengthOfLongestSubstring(s) << \"\\n\";\n")),
  java=(JAVA_LINE_HEAD, j_stub("int lengthOfLongestSubstring(String s)", "0"), jmain(JAVA_LINE_MAIN + "        System.out.println(lengthOfLongestSubstring(s));\n")),
  ref="""def length_of_longest_substring(s):
    last, start, best = {}, 0, 0
    for i, c in enumerate(s):
        if last.get(c, -1) >= start:
            start = last[c] + 1
        last[c] = i
        best = max(best, i - start + 1)
    return best
""")


# Browser History
def browser(q_count):
    ops = []
    for _ in range(q_count):
        r = R.random()
        if r < 0.45:
            ops.append("visit " + word(R.randint(3, 8), "abcdefghij") + ".com")
        else:
            ops.append(("back " if r < 0.75 else "forward ") + str(R.randint(1, 5)))
    return "home.com\n" + line(len(ops)) + "".join(o + "\n" for o in ops)


def browser_in(home, ops):
    return line(home) + line(len(ops)) + "".join(o + "\n" for o in ops)


q(title="Browser History Using Doubly Linked List", count=1, difficulty="Medium", url="https://leetcode.com/problems/design-browser-history/", lc="design-browser-history",
  input_format="<p>The first line contains <code>homepage</code>. The second line contains <code>q</code>, the number of operations. Each of the next <code>q</code> lines is one of <code>visit url</code>, <code>back steps</code> or <code>forward steps</code>.</p>",
  output_format="<p>For each <code>back</code> and <code>forward</code> operation, print the returned URL on its own line.</p>",
  examples=[browser_in("leetcode.com", ["visit google.com", "visit facebook.com", "visit youtube.com", "back 1", "back 1", "forward 1", "visit linkedin.com", "forward 2", "back 2", "back 7"])],
  gen=[browser_in("a.com", ["back 1"]), browser_in("a.com", ["forward 3"]), browser_in("a.com", ["visit b.com", "visit c.com", "back 5", "forward 5"]), browser_in("x.com", ["visit y.com", "back 1", "visit z.com", "forward 1", "back 1"]),
       browser_in("one.com", ["visit two.com", "visit three.com", "back 2", "visit four.com", "forward 1", "back 1", "back 1", "forward 2"]), browser(20), browser(100), browser(400), browser(1500)],
  py=("import sys\n\n\n", "class BrowserHistory:\n    def __init__(self, homepage):\n        # Type the solution here\n        pass\n\n    def visit(self, url):\n        pass\n\n    def back(self, steps):\n        return \"\"\n\n    def forward(self, steps):\n        return \"\"\n",
      "\n\nlines = sys.stdin.read().split(\"\\n\")\nbrowser = BrowserHistory(lines[0].strip())\nfor op in lines[2:2 + int(lines[1])]:\n    name, arg = op.split()\n    if name == \"visit\":\n        browser.visit(arg)\n    else:\n        print(getattr(browser, name)(int(arg)))\n"),
  cpp=(CPP_HEAD, "class BrowserHistory {\npublic:\n    BrowserHistory(string homepage) {\n        // Type the solution here\n    }\n\n    void visit(string url) {\n    }\n\n    string back(int steps) {\n        return \"\";\n    }\n\n    string forward(int steps) {\n        return \"\";\n    }\n};\n",
       cmain("    string home, name, arg;\n    int q;\n    cin >> home >> q;\n    BrowserHistory browser(home);\n    while (q--) {\n        cin >> name >> arg;\n        if (name == \"visit\") browser.visit(arg);\n        else if (name == \"back\") cout << browser.back(stoi(arg)) << \"\\n\";\n        else cout << browser.forward(stoi(arg)) << \"\\n\";\n    }\n")),
  java=(JAVA_LINE_HEAD, "    static class BrowserHistory {\n        BrowserHistory(String homepage) {\n            // Type the solution here\n        }\n\n        void visit(String url) {\n        }\n\n        String back(int steps) {\n            return \"\";\n        }\n\n        String forward(int steps) {\n            return \"\";\n        }\n    }\n",
        jmain("        String[] tok = new String(System.in.readAllBytes()).trim().split(\"\\\\s+\");\n        BrowserHistory browser = new BrowserHistory(tok[0]);\n        int q = Integer.parseInt(tok[1]);\n        StringBuilder sb = new StringBuilder();\n        for (int i = 0; i < q; i++) {\n            String name = tok[2 + 2 * i], arg = tok[3 + 2 * i];\n            if (name.equals(\"visit\")) browser.visit(arg);\n            else sb.append(name.equals(\"back\") ? browser.back(Integer.parseInt(arg)) : browser.forward(Integer.parseInt(arg))).append(\"\\n\");\n        }\n        System.out.print(sb);\n")),
  ref="""class BrowserHistory:
    def __init__(self, homepage):
        self.pages, self.cur = [homepage], 0

    def visit(self, url):
        del self.pages[self.cur + 1:]
        self.pages.append(url)
        self.cur += 1

    def back(self, steps):
        self.cur = max(0, self.cur - steps)
        return self.pages[self.cur]

    def forward(self, steps):
        self.cur = min(len(self.pages) - 1, self.cur + steps)
        return self.pages[self.cur]
""")

# Count and Say
q(title="Count and Say", count=1, difficulty="Medium", url="https://leetcode.com/problems/count-and-say/", lc="count-and-say",
  input_format="<p>A single integer <code>n</code>.</p>",
  output_format="<p>Print the <code>n</code>-th element of the count-and-say sequence.</p>",
  examples=[line(4), line(1)],
  gen=[line(2), line(3), line(5), line(6), line(10), line(15), line(25), line(30)],
  py=(PY_IO + "n = read_int()\n\n\n", py_stub("def count_and_say(n):", '""'), "\n\nprint(count_and_say(n))\n"),
  cpp=(CPP_HEAD, c_stub("string countAndSay(int n)", '""'), cmain("    int n;\n    cin >> n;\n    cout << countAndSay(n) << \"\\n\";\n")),
  java=(JAVA_HEAD, j_stub("String countAndSay(int n)", '""'), jmain_tok("        int n = nextInt();\n        System.out.println(countAndSay(n));\n")),
  ref="""def count_and_say(n):
    s = "1"
    for _ in range(n - 1):
        out, i = [], 0
        while i < len(s):
            j = i
            while j < len(s) and s[j] == s[i]:
                j += 1
            out.append(str(j - i) + s[i])
            i = j
        s = "".join(out)
    return s
""")

# Daily Temperatures
q(title="Daily Temperatures", count=1, difficulty="Medium", url="https://leetcode.com/problems/daily-temperatures/", lc="daily-temperatures",
  input_format="<p>The first line contains <code>n</code>, the number of days. The second line contains <code>n</code> integers: <code>temperatures</code>.</p>",
  output_format="<p>Print the <code>answer</code> array, separated by spaces.</p>",
  examples=[arr([73, 74, 75, 71, 69, 72, 76, 73]), arr([30, 40, 50, 60]), arr([30, 60, 90])],
  gen=[arr([50]), arr([90, 80, 70, 60]), arr([70, 70, 70, 71]), arr([55, 38, 53, 81, 61, 93, 97, 32, 43, 78]), arr(ints(100, 30, 100)), arr(ints(5000, 30, 100)), arr(list(range(100, 30, -1)) * 50)],
  py=(PY_IO + "temperatures = read_list()\n\n\n", py_stub("def daily_temperatures(temperatures):", "[]"), "\n\nprint(\" \".join(map(str, daily_temperatures(temperatures))))\n"),
  cpp=(CPP_HEAD, c_stub("vector<int> dailyTemperatures(vector<int>& temperatures)", "{}"), cmain("    vector<int> temperatures = readVec();\n    printVec(dailyTemperatures(temperatures));\n")),
  java=(JAVA_HEAD, j_stub("int[] dailyTemperatures(int[] temperatures)", "new int[0]"), jmain_tok("        int[] temperatures = readArr();\n        System.out.println(join(dailyTemperatures(temperatures)));\n")),
  ref="""def daily_temperatures(temperatures):
    out, stack = [0] * len(temperatures), []
    for i, t in enumerate(temperatures):
        while stack and temperatures[stack[-1]] < t:
            j = stack.pop()
            out[j] = i - j
        stack.append(i)
    return out
""")


# Two Sum II: exactly one pair may sum to target.
def two_sum_case(n, lo, hi):
    while True:
        a = sorted(ints(n, lo, hi))
        i, j = sorted(R.sample(range(n), 2))
        t = a[i] + a[j]
        seen, pairs = {}, 0
        for x in a:
            pairs += seen.get(t - x, 0)
            seen[x] = seen.get(x, 0) + 1
        if pairs == 1:
            return arr(a) + line(t)


def two_sum_big(n):
    # Only 999 + 1000 can reach 1999, so the pair is unique however many duplicates the rest has.
    return arr(sorted(ints(n - 2, -1000, 998)) + [999, 1000]) + line(1999)


q(title="Two Sum II - Sorted Array", count=1, difficulty="Medium", url="https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/", lc="two-sum-ii-input-array-is-sorted",
  input_format="<p>The first line contains <code>n</code>, the length of <code>numbers</code>. The second line contains <code>n</code> integers in non-decreasing order: <code>numbers</code>. The third line contains <code>target</code>.</p>",
  output_format="<p>Print <code>index1</code> and <code>index2</code> (1-indexed) separated by a space.</p>",
  examples=[arr([2, 7, 11, 15]) + line(9), arr([2, 3, 4]) + line(6), arr([-1, 0]) + line(-1)],
  gen=[arr([0, 0]) + line(0), arr([1, 2, 3, 4, 4, 9, 56, 90]) + line(8), arr([-3, -1, 0, 2, 5]) + line(4), arr([5, 25, 75]) + line(100), two_sum_case(30, -100, 100), two_sum_case(300, -1000, 1000), two_sum_big(4000)],
  py=(PY_IO + "numbers = read_list()\ntarget = read_int()\n\n\n", py_stub("def two_sum(numbers, target):", "[0, 0]"), "\n\nprint(\" \".join(map(str, two_sum(numbers, target))))\n"),
  cpp=(CPP_HEAD, c_stub("vector<int> twoSum(vector<int>& numbers, int target)", "{0, 0}"), cmain("    vector<int> numbers = readVec();\n    int target;\n    cin >> target;\n    printVec(twoSum(numbers, target));\n")),
  java=(JAVA_HEAD, j_stub("int[] twoSum(int[] numbers, int target)", "new int[]{0, 0}"), jmain_tok("        int[] numbers = readArr();\n        int target = nextInt();\n        System.out.println(join(twoSum(numbers, target)));\n")),
  ref="""def two_sum(numbers, target):
    lo, hi = 0, len(numbers) - 1
    while numbers[lo] + numbers[hi] != target:
        if numbers[lo] + numbers[hi] < target:
            lo += 1
        else:
            hi -= 1
    return [lo + 1, hi + 1]
""")

# Josephus Problem (GfG)
q(title="Josephus Problem", count=1, difficulty="Medium", url="https://www.geeksforgeeks.org/josephus-problem/",
  statement="<p>There are <code>n</code> people standing in a circle, numbered from <code>1</code> to <code>n</code>. Starting from person 1, every <code>k</code>-th person is eliminated, going around the circle. The process continues until only one person remains.</p><p>Given <code>n</code> and <code>k</code>, return the position (1-based) of the person who survives.</p>",
  constraints="<ul><li><code>1 &lt;= n &lt;= 10<sup>4</sup></code></li><li><code>1 &lt;= k &lt;= 10<sup>4</sup></code></li></ul>",
  explanations=["People 2, 4, 1 and 5 are eliminated in that order, so person 3 survives.", "The elimination order is 3, 6, 2, 7, 5, 1, so person 4 survives."],
  input_format="<p>A single line with two integers <code>n</code> and <code>k</code>.</p>",
  output_format="<p>Print the position of the survivor.</p>",
  examples=["5 2\n", "7 3\n"],
  gen=["1 1\n", "1 5\n", "6 1\n", "2 2\n", "10 10\n", "41 3\n", "500 77\n", "10000 9999\n"],
  py=(PY_IO + "n, k = read_int(), read_int()\n\n\n", py_stub("def josephus(n, k):", "0"), "\n\nprint(josephus(n, k))\n"),
  cpp=(CPP_HEAD, c_stub("int josephus(int n, int k)", "0"), cmain("    int n, k;\n    cin >> n >> k;\n    cout << josephus(n, k) << \"\\n\";\n")),
  java=(JAVA_HEAD, j_stub("int josephus(int n, int k)", "0"), jmain_tok("        int n = nextInt(), k = nextInt();\n        System.out.println(josephus(n, k));\n")),
  ref="""def josephus(n, k):
    pos = 0
    for size in range(2, n + 1):
        pos = (pos + k) % size
    return pos + 1
""")

# ---------------------------------------------------------------- statement from LeetCode


def fetch(slug):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, slug + ".json")
    if not os.path.exists(path):
        body = json.dumps({"query": "query q($s:String!){question(titleSlug:$s){content}}", "variables": {"s": slug}}).encode()
        # curl, not urllib: python.org builds on macOS often lack CA certificates.
        out = subprocess.run(["curl", "-sf", "-m", "30", "https://leetcode.com/graphql", "-H", "Content-Type: application/json", "-H", "Referer: https://leetcode.com", "--data-binary", "@-"], input=body, capture_output=True, check=True).stdout
        data = json.loads(out)
        with open(path, "w") as f:
            json.dump(data, f)
        time.sleep(0.5)
    with open(path) as f:
        return json.load(f)["data"]["question"]["content"]


def text(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h))).strip()


def split_leetcode(content):
    """-> statement html, [(images html, explanation text)] per example, constraints html, follow-up html."""
    content = content.replace("<p>&nbsp;</p>", "")
    parts = re.split(r'<p>\s*<strong class="example">Example(?: \d+)?:</strong>\s*</p>', content)
    statement, rest = parts[0], parts[1:]
    tail = rest[-1] if rest else ""
    cons = re.split(r"<p>\s*<strong>Constraints:</strong>\s*</p>", tail)
    rest[-1] = cons[0]
    constraints, follow = (cons[1], "") if len(cons) > 1 else ("", "")
    m = re.search(r"<p>\s*(<strong>)?\s*Follow[ -]?up", constraints, re.I)
    if m:
        constraints, follow = constraints[: m.start()], constraints[m.start():]
    examples = []
    for ex in rest:
        imgs = "".join(re.findall(r"<img[^>]*>", ex))
        m = re.search(r"Explanation:?\s*</strong>(.*?)(</pre>|</div>\s*$|$)", ex, re.S)
        examples.append((imgs, text(m.group(1)) if m else ""))
    return statement.strip(), examples, constraints.strip(), follow.strip()


def pre(s):
    return "<pre>" + html.escape(s.rstrip("\n")) + "</pre>"


def description(spec, expected):
    if "lc" in spec:
        statement, exs, constraints, follow = split_leetcode(fetch(spec["lc"]))
    else:
        statement, constraints, follow = spec["statement"], spec["constraints"], ""
        exs = [("", e) for e in spec["explanations"]]
    out = [statement, "<h3>Input Format</h3>", spec["input_format"], "<h3>Output Format</h3>", spec["output_format"], "<h3>Constraints</h3>", constraints, "<h3>Examples</h3>"]
    for i, inp in enumerate(spec["examples"]):
        imgs, expl = exs[i] if i < len(exs) else ("", "")
        out += [imgs, "<p><strong>Input</strong></p>", pre(inp), "<p><strong>Output</strong></p>", pre(expected[i])]
        if expl:
            out.append("<p><strong>Explanation:</strong> " + html.escape(expl, quote=False) + "</p>")
    if follow:
        out.append(follow)
    return "\n".join(x for x in out if x)


# ---------------------------------------------------------------- run and check


def run(cmd, inp, cwd=None):
    r = subprocess.run(cmd, input=inp, capture_output=True, text=True, timeout=10, cwd=cwd)
    if r.returncode:
        raise RuntimeError(f"{cmd} failed: {r.stderr[-500:]}")
    return r.stdout


def check_compiled(spec, tests, javac):
    with tempfile.TemporaryDirectory() as d:
        src = os.path.join(d, "main.cpp")
        with open(src, "w") as f:
            f.write("".join(spec["cpp"]))
        subprocess.run(["g++", "-std=c++17", "-O2", "-o", os.path.join(d, "main"), src], check=True)
        for t in tests:
            run([os.path.join(d, "main")], t)
        if javac:
            with open(os.path.join(d, "Main.java"), "w") as f:
                f.write("".join(spec["java"]))
            subprocess.run([javac, "Main.java"], check=True, cwd=d)
            java = os.path.join(os.path.dirname(javac), "java")
            for t in tests:
                run([java, "-cp", d, "Main"], t)


def sql(s):
    return "'" + s.replace("'", "''") + "'"


def main():
    check = "--check" in sys.argv
    javac = sys.argv[sys.argv.index("--javac") + 1] if "--javac" in sys.argv else None
    rows = []
    for spec in Q:
        tests = spec["examples"] + spec["gen"]
        assert len(tests) == TOTAL, (spec["title"], len(tests))
        assert len(set(tests)) == TOTAL, (spec["title"], "duplicate test")
        assert all(len(t) < 20_000 for t in tests), spec["title"]  # keeps each SQL file small enough for the SQL Editor
        py = spec["py"][0] + spec["ref"] + spec["py"][2]
        expected = [run([sys.executable, "-I", "-c", py], t) for t in tests]
        if check:
            check_compiled(spec, tests, javac)
        block = {lang: dict(zip(("prefix", "starter", "suffix"), spec[key])) for lang, key in (("python", "py"), ("cpp", "cpp"), ("java", "java"))}
        cases = [{"input": t, "expected": e} for t, e in zip(tests, expected)]
        desc = description(spec, expected)
        # The page renders this HTML as is; LeetCode content should never carry scripts or event handlers.
        assert not re.search(r"<script|<iframe|\son\w+\s*=|javascript:", desc, re.I), spec["title"]
        rows.append((spec, desc, block, cases))
        print(f"ok  {spec['title']}  ({max(map(len, tests))} B largest input)", file=sys.stderr)

    stmts = []
    for spec, desc, block, cases in rows:
        slug = re.sub(r"[^a-z0-9]+", "-", spec["title"].lower()).strip("-")
        source = "leetcode" if "leetcode.com" in spec["url"] else "gfg"
        stmts.append(f"""
with q as (
  insert into public.questions (slug, title, description_html, source, source_url, difficulty, block_code, tests, published, belt, belt_count, created_by)
  values ({sql(slug)}, {sql(spec['title'])}, {sql(desc)}, {sql(source)}, {sql(spec['url'])}, {sql(spec['difficulty'])},
    {sql(json.dumps(block))}::jsonb, {sql(json.dumps(cases[:3]))}::jsonb, true, {sql(BELT)}, {spec['count']},
    (select id from auth.users order by created_at limit 1))
  on conflict (source_url) do update set title = excluded.title, description_html = excluded.description_html, difficulty = excluded.difficulty,
    block_code = excluded.block_code, tests = excluded.tests, published = true, belt = excluded.belt, belt_count = excluded.belt_count
  returning id
)
insert into public.hidden_tests (question_id, tests) select id, {sql(json.dumps(cases[3:]))}::jsonb from q
on conflict (question_id) do update set tests = excluded.tests;""")

    # The SQL Editor rejects large pastes, so the questions go into several files of at most ~PART_BYTES each.
    parts, cur = [], []
    for st in stmts:
        if cur and sum(map(len, cur)) + len(st) > PART_BYTES:
            parts.append(cur)
            cur = []
        cur.append(st)
    parts.append(cur)
    for old in os.listdir(HERE):
        if re.fullmatch(r"blue_belt(_\d+)?\.sql", old):
            os.remove(os.path.join(HERE, old))
    for i, part in enumerate(parts, 1):
        head = [f"-- Generated by supabase/seed/blue_belt.py (part {i} of {len(parts)}). Do not edit by hand: change the script and run it again.",
                "-- Run in Supabase: SQL Editor -> New query -> paste -> Run. Run supabase/belts.sql first. Parts can run in any order.",
                "-- Questions are owned by the first user who signed up (the project owner). Running it again updates them in place.",
                "begin;"]
        with open(os.path.join(HERE, f"blue_belt_{i}.sql"), "w") as f:
            f.write("\n".join(head + part + ["\ncommit;\n"]))
    print(f"wrote {len(rows)} questions", file=sys.stderr)


if __name__ == "__main__":
    main()
