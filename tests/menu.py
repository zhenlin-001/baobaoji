"""测试用的一周菜谱：鳕鱼 2 顿，排骨 3 顿，蛋黄 4 个。"""
def f(n, q, u="克"): return {"n": n, "q": q, "u": u}
def x(t, name, *fs, how="蒸熟压碎，拌进粥里"): return {"t": t, "name": name, "foods": list(fs), "how": how}
def week(cod=(0, 3), rib=(1, 4, 6), egg=(0, 2, 4, 6), bad=None):
    days = []
    for d in range(7):
        a = x("早上", "蛋黄小米粥", f("小米", 20), f("蛋黄", 1, "个")) if d in egg else x("早上", "南瓜燕麦粥", f("燕麦", 20), f("南瓜", 30))
        b = x("中午", "真鳕鱼西兰花粥", f("真鳕鱼", 25), f("西兰花", 30), f("大米", 20), how="鱼蒸熟去刺，西兰花煮软切碎") if d in cod else x("中午", "排骨胡萝卜烂面", f("排骨", 30), f("胡萝卜", 25), f("面条", 20)) if d in rib else x("中午", "牛肉菠菜粥", f("牛肉", 25), f("菠菜", 25), f("大米", 20))
        c = x("下午", "香蕉", f("香蕉", .5, "根"), how="切小块") if d % 2 else x("下午", "苹果泥", f("苹果", 40), how="蒸软压泥"); days.append([a, b, c])
    if bad: days[bad[0]][bad[1]] = bad[2]
    return {"want": [{"n": "鳕鱼", "q": 2, "u": "顿"}, {"n": "排骨", "q": 3, "u": "顿"}, {"n": "蛋黄", "q": 4, "u": "个"}, {"n": "牛油果", "q": 5, "u": "顿"}], "days": days, "say": ""}

def flat(w): return {"want": w["want"], "meals": [{"d": i + 1, **y} for i, d in enumerate(w["days"]) for y in d], "say": w["say"]}
