#set page(width: 145mm, height: 196mm, margin: 16mm)
#set text(font: ("Libertinus Serif", "BIZ UDPGothic"), lang: "ja", size: 12pt, fill: rgb("#173340"))
#set par(leading: .9em)
#let green = rgb("#00776e")
#text(fill: green, size: 12pt, weight: "bold")[MILFILE   /   TYPST     01]
#v(5mm)
#text(size: 23pt, weight: "bold")[森の家の面積]
#v(3mm)
#line(length: 100%, stroke: .8pt + green)

#let width = 8
#let depth = 6.4
#let terrace = 1.5
幅 #width m、奥行き #depth m の家に、奥行き #terrace m のテラスを加えます。

$ A = w (d + t) $
$ = #width times (#depth + #terrace) = #(width*(depth+terrace)) "m"^2 $

#v(3mm)
#block(width: 100%, inset: 12pt, radius: 5pt, fill: rgb("#e4f4ef"))[
  #text(fill: green, weight: "bold")[面積の内訳] \
  室内 #h(1fr) #(width*depth) ㎡ \
  テラス #h(1fr) #(width*terrace) ㎡
]
#v(1fr)
#text(size: 9pt, fill: green)[右上のメニューからソースを確認できます。]
