import turtle
import math

def flor():
    t = turtle.Turtle()
    t.speed(0)
    t.hideturtle()
    turtle.bgcolor('black')
    
    t.pensize(2)
    
    palavra = "Te amo"
    cores = ['#ff6b9d', '#ff9f1c', '#ffd166', '#6bcf7f', '#4d96ff']
    
    for petala in range(12):
        t.color(cores[petala % len(cores)])
        
        for angle in range(0, 180, 10):
            rad = math.radians(angle)
            r = 100 + 30 * math.sin(rad * 3)
            x = r * math.cos(rad)
            y = r * math.sin(rad)
            
            t.penup()
            t.goto(x, y)
            t.pendown()
            t.write(palavra, align='center', font=('Arial', 10, 'bold'))
        
        t.right(30)
    
    turtle.done()

if __name__ == '__main__':
    flor()
