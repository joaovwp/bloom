import turtle
import math

def estrela():
    t = turtle.Turtle()
    t.speed(0)
    t.hideturtle()
    turtle.bgcolor('black')
    
    t.pensize(2)
    
    palavra = "Você é especial"
    cores = ['#ffd700', '#ff6b9d', '#00ff00', '#00ffff', '#ff00ff']
    
    for angle in range(0, 360, 6):
        rad = math.radians(angle)
        r = 150 + 50 * math.sin(rad * 5)
        x = r * math.cos(rad)
        y = r * math.sin(rad)
        
        t.color(cores[int(angle / 6) % len(cores)])
        t.penup()
        t.goto(x, y)
        t.pendown()
        t.write(palavra, align='center', font=('Arial', 10, 'bold'))
    
    turtle.done()

if __name__ == '__main__':
    estrela()
