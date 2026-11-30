import turtle
import math

def espiral():
    t = turtle.Turtle()
    t.speed(0)
    t.hideturtle()
    turtle.bgcolor('black')
    
    t.pensize(2)
    
    palavra = "Para sempre"
    
    for i in range(200):
        angle = i * 0.1
        r = i * 0.8
        x = r * math.cos(angle)
        y = r * math.sin(angle)
        
        t.color(f'#{int(255 * (i / 200)):02x}{int(255 * (1 - i / 200)):02x}ff')
        t.penup()
        t.goto(x, y)
        t.pendown()
        t.write(palavra, align='center', font=('Arial', 8, 'bold'))
    
    turtle.done()

if __name__ == '__main__':
    espiral()
