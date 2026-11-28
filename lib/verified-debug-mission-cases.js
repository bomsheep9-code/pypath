// Fixed sample inputs and outputs checked against the twelve original Debug Missions.
export const verifiedDebugMissionCases = {
  "debug-ch1-int": {
    "title": "String Plus Number",
    "chapterId": 1,
    "starterCode": "age = input()\nprint(age + 1)\n",
    "tests": [
      {
        "input": "20",
        "expected": "21"
      }
    ]
  },
  "debug-ch1-print": {
    "title": "Missing Parenthesis",
    "chapterId": 1,
    "starterCode": "name = input()\nprint(\"Hello \" + name\n",
    "tests": [
      {
        "input": "Nina",
        "expected": "Hello Nina"
      }
    ]
  },
  "debug-ch2-area": {
    "title": "Wrong Operator",
    "chapterId": 2,
    "starterCode": "width = int(input())\nheight = int(input())\narea = width + height\nprint(area)\n",
    "tests": [
      {
        "input": "4\n5",
        "expected": "20"
      }
    ]
  },
  "debug-ch2-average": {
    "title": "Integer Average",
    "chapterId": 2,
    "starterCode": "a = float(input())\nb = float(input())\navg = a + b / 2\nprint(avg)\n",
    "tests": [
      {
        "input": "6\n8",
        "expected": "7.0"
      }
    ]
  },
  "debug-ch3-boundary": {
    "title": "Pass Boundary",
    "chapterId": 3,
    "starterCode": "score = int(input())\nif score > 50:\n    print(\"Pass\")\nelse:\n    print(\"Fail\")\n",
    "tests": [
      {
        "input": "50",
        "expected": "Pass"
      }
    ]
  },
  "debug-ch3-indent": {
    "title": "Indentation Bug",
    "chapterId": 3,
    "starterCode": "n = int(input())\nif n % 2 == 0:\nprint(\"Even\")\nelse:\n    print(\"Odd\")\n",
    "tests": [
      {
        "input": "4",
        "expected": "Even"
      }
    ]
  },
  "debug-ch4-index": {
    "title": "Off-by-One",
    "chapterId": 4,
    "starterCode": "items = input().split()\nfor i in range(len(items) + 1):\n    print(items[i])\n",
    "tests": [
      {
        "input": "apple banana pear",
        "expected": "apple\nbanana\npear"
      }
    ]
  },
  "debug-ch4-loop": {
    "title": "Infinite-ish Counter",
    "chapterId": 4,
    "starterCode": "count = 0\nwhile count < 3:\n    print(count)\n    # missing update\n",
    "tests": [
      {
        "input": "",
        "expected": "0\n1\n2"
      }
    ]
  },
  "debug-ch5-parameter": {
    "title": "Wrong Variable",
    "chapterId": 5,
    "starterCode": "def add_one(n):\n    return x + 1\n\nvalue = int(input())\nprint(add_one(value))\n",
    "tests": [
      {
        "input": "5",
        "expected": "6"
      }
    ]
  },
  "debug-ch5-return": {
    "title": "Missing Return",
    "chapterId": 5,
    "starterCode": "def double(n):\n    n * 2\n\nx = int(input())\nprint(double(x))\n",
    "tests": [
      {
        "input": "10",
        "expected": "20"
      }
    ]
  },
  "debug-ch6-best": {
    "title": "Bad Initial Best",
    "chapterId": 6,
    "starterCode": "nums = list(map(int, input().split()))\nbest = 0\nfor n in nums:\n    if n > best:\n        best = n\nprint(best)\n",
    "tests": [
      {
        "input": "-8 -3 -5",
        "expected": "-3"
      }
    ]
  },
  "debug-ch6-counter": {
    "title": "Count Condition",
    "chapterId": 6,
    "starterCode": "nums = list(map(int, input().split()))\ncount = 0\nfor n in nums:\n    if n > 10:\n        pass\n    count += 1\nprint(count)\n",
    "tests": [
      {
        "input": "5 11 20 10 12",
        "expected": "3"
      }
    ]
  }
};

function normalizeCode(source) { return String(source ?? "").replace(/\r\n?/g, "\n").trim(); }

export function verifiedDebugCasesFor(mission = {}) {
  const item = verifiedDebugMissionCases[String(mission.id || "")];
  if (!item || String(mission.title || "").trim() !== item.title || Number(mission.chapterId) !== item.chapterId) return [];
  const source = mission.starterCode || mission.brokenCode || "";
  if (normalizeCode(source) !== normalizeCode(item.starterCode)) return [];
  return item.tests.map((test) => ({ ...test }));
}
